-- 1) กันคนสร้างกล่องจำนวนมากจนฐานข้อมูลเต็ม
-- 2) แจ้งเตือน: เก็บแค่ปลายทางของเบราว์เซอร์กับเวลาที่ต้องส่ง ไม่มีชื่อยาหรือข้อความ
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

alter table public.vaults add column created_at timestamptz not null default now();
create index vaults_created_at on public.vaults (created_at);

create table public.reminders (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  -- ส่งได้เฉพาะบริการแจ้งเตือนของเบราว์เซอร์ กันการใช้เซิร์ฟเวอร์เราไปยิงที่อื่น
  endpoint text not null check (
    length(endpoint) <= 1000 and
    endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[^[:space:]]+$'
  ),
  times timestamptz[] not null default '{}' check (cardinality(times) <= 60 and array_position(times, null) is null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.reminders is 'Push endpoint and send times only. Text is built on the device.';
create index reminders_next on public.reminders ((times[1]));
create index reminders_created_at on public.reminders (created_at);

alter table public.reminders enable row level security;
revoke all on public.reminders from anon, authenticated, service_role;
grant select, delete on public.reminders to anon;
grant insert (id, endpoint, times), update (id, endpoint, times) on public.reminders to anon;

create policy "read own reminder" on public.reminders for select to anon
  using (id = (select private.request_vault_id()));
create policy "create own reminder" on public.reminders for insert to anon
  with check (id = (select private.request_vault_id()));
create policy "update own reminder" on public.reminders for update to anon
  using (id = (select private.request_vault_id()))
  with check (id = (select private.request_vault_id()));
create policy "delete own reminder" on public.reminders for delete to anon
  using (id = (select private.request_vault_id()));

-- จำกัดจำนวนแถวใหม่ต่อชั่วโมงและขนาดรวม ข้อมูลเดิมของทุกคนยังใช้ได้ตามปกติ
create function private.limit_growth() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  recent integer;
begin
  if tg_table_name = 'vaults' then
    if tg_op = 'UPDATE' then
      if octet_length(new.data) > octet_length(old.data) + 65536
        and pg_total_relation_size('public.vaults') > 400 * 1024 * 1024 then
        raise exception 'storage limit' using errcode = '53400';
      end if;
      return new;
    end if;
    -- ใช้เวลาของเซิร์ฟเวอร์เสมอ ไม่เชื่อค่าที่ส่งมา
    new.created_at := now();
    if pg_total_relation_size('public.vaults') > 300 * 1024 * 1024 then
      raise exception 'storage limit' using errcode = '53400';
    end if;
    select count(*) into recent from public.vaults where created_at > now() - interval '1 hour';
  else
    new.updated_at := now();
    if tg_op = 'UPDATE' or exists (select 1 from public.reminders r where r.id = new.id) then
      return new;
    end if;
    select count(*) into recent from public.reminders where created_at > now() - interval '1 hour';
  end if;
  if recent >= 100 then
    raise exception 'too many new rows' using errcode = '53400';
  end if;
  return new;
end
$$;
revoke all on function private.limit_growth() from public;
create trigger limit_growth before insert or update on public.vaults
  for each row execute function private.limit_growth();
create trigger limit_growth before insert or update on public.reminders
  for each row execute function private.limit_growth();

-- กุญแจ VAPID: ฟังก์ชัน remind สร้างเองครั้งแรก ส่วนลับอยู่ใน Vault ไม่ผ่านมือใคร
create table private.push_key (only_one boolean primary key default true check (only_one), public_key text not null);
revoke all on private.push_key from anon, authenticated, service_role;

create function public.push_public_key() returns text
language sql stable security definer set search_path = ''
as $$ select public_key from private.push_key $$;

create function public.push_begin(secret text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when exists (select 1 from vault.decrypted_secrets where name = 'remind_cron' and decrypted_secret = push_begin.secret)
    then jsonb_build_object('jwk', (select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'remind_vapid')) end
$$;

create function public.push_save_key(public_key text, jwk jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- ถ้ามีแล้วจะชน primary key และไม่ทับของเดิม
  insert into private.push_key (public_key) values (push_save_key.public_key);
  perform vault.create_secret(jwk::text, 'remind_vapid');
end
$$;

-- หยิบรายการที่ถึงเวลาแล้วตัดเวลานั้นทิ้งในครั้งเดียว จึงไม่ส่งซ้ำ ที่เลยมาเกิน 30 นาทีไม่ส่ง
create function public.push_claim() returns table (id text, endpoint text)
language sql volatile security definer set search_path = ''
as $$
  with due as (
    select r.id, r.endpoint, r.times from public.reminders r
    where r.times[1] <= now() order by r.times[1] limit 200 for update skip locked
  ), cut as (
    update public.reminders r
    set times = coalesce((select array_agg(t order by t) from unnest(d.times) t where t > now()), '{}')
    from due d where r.id = d.id
    returning r.id
  )
  select d.id, d.endpoint from due d join cut c on c.id = d.id
  where exists (select 1 from unnest(d.times) t where t <= now() and t > now() - interval '30 minutes')
$$;

create function public.push_drop(ids text[]) returns void
language sql volatile security definer set search_path = ''
as $$ delete from public.reminders where id = any(ids) $$;

revoke all on function public.push_public_key(), public.push_begin(text), public.push_save_key(text, jsonb),
  public.push_claim(), public.push_drop(text[]) from public, anon, authenticated;
grant execute on function public.push_public_key() to anon;
grant execute on function public.push_begin(text), public.push_save_key(text, jsonb), public.push_claim(),
  public.push_drop(text[]) to service_role;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'remind_cron');

create function private.call_remind() returns void
language sql volatile security definer set search_path = ''
as $$
  select net.http_post(
    url := 'https://tqhrffudkzgsekutvfpe.supabase.co/functions/v1/remind',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron',
      (select decrypted_secret from vault.decrypted_secrets where name = 'remind_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
$$;
revoke all on function private.call_remind() from public;

-- เรียกฟังก์ชันเฉพาะเมื่อมีอะไรต้องส่งจริง
select cron.schedule('remind', '*/5 * * * *',
  $$select private.call_remind() where exists (select 1 from public.reminders where times[1] <= now())$$);
-- เก็บกวาดปลายทางที่เลิกใช้และประวัติของ cron
select cron.schedule('remind-tidy', '17 20 * * *',
  $$delete from public.reminders where updated_at < now() - interval '60 days';
    delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
