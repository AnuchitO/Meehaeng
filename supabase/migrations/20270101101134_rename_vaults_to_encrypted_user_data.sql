-- ชื่อใหม่ให้รู้ทันทีว่าเก็บอะไร: ข้อมูลผู้ใช้ที่เข้ารหัสจากเครื่องแล้ว 1 แถวต่อ 1 รหัส sync
set local lock_timeout = '5s';

alter table public.vaults rename to encrypted_user_data;
alter index public.vaults_created_at rename to encrypted_user_data_created_at;
alter table public.encrypted_user_data rename constraint vaults_pkey to encrypted_user_data_pkey;
alter table public.encrypted_user_data rename constraint vaults_id_check to encrypted_user_data_id_check;
alter table public.encrypted_user_data rename constraint vaults_version_check to encrypted_user_data_version_check;
alter table public.encrypted_user_data rename constraint vaults_data_check to encrypted_user_data_data_check;
alter policy "read own vault" on public.encrypted_user_data rename to "read own data";
alter policy "create own vault" on public.encrypted_user_data rename to "create own data";
alter policy "update own vault" on public.encrypted_user_data rename to "update own data";
alter policy "delete own vault" on public.encrypted_user_data rename to "delete own data";

create or replace function private.limit_growth() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare
  recent integer;
begin
  if tg_table_name = 'encrypted_user_data' then
    if tg_op = 'UPDATE' then
      if octet_length(new.data) > octet_length(old.data) + 65536
        and pg_total_relation_size('public.encrypted_user_data') > 400 * 1024 * 1024 then
        raise exception 'storage limit' using errcode = '53400';
      end if;
      return new;
    end if;
    new.created_at := now();
    if pg_total_relation_size('public.encrypted_user_data') > 300 * 1024 * 1024 then
      raise exception 'storage limit' using errcode = '53400';
    end if;
    select count(*) into recent from public.encrypted_user_data where created_at > now() - interval '1 hour';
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
$function$;

-- ทางผ่านชั่วคราวให้เว็บรุ่นเดิมทำงานต่อได้ระหว่าง deploy ใช้สิทธิ์ของผู้เรียก RLS จึงคุมเหมือนเดิม
-- ลบใน migration ถัดไป
create view public.vaults with (security_invoker = true) as
  select id, version, data, updated_at, created_at from public.encrypted_user_data;
revoke all on public.vaults from public, anon, authenticated, service_role;
grant select, insert, delete on public.vaults to anon;
grant update (version, data) on public.vaults to anon;

notify pgrst, 'reload schema';
