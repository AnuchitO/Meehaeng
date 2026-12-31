-- กล่องเก็บข้อมูล sync ที่เข้ารหัสมาจากเครื่องผู้ใช้แล้ว ไม่มีบัญชีผู้ใช้
-- id = sha256 ของ access token ที่เครื่องผู้ใช้ส่งมาใน header x-vault-token
create table public.vaults (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  version integer not null default 1 check (version > 0),
  data text not null check (data like 'v1.%' and octet_length(data) <= 1500000),
  updated_at timestamptz not null default now()
);

comment on table public.vaults is 'Client-side encrypted sync data. The server never sees the key.';

alter table public.vaults enable row level security;

revoke all on public.vaults from anon, authenticated;
grant select, insert, delete on public.vaults to anon;
grant update (version, data) on public.vaults to anon;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon;

-- ไม่มี token หรือรูปแบบผิด จะได้ null ซึ่งไม่ตรงกับแถวไหนเลย
create function private.request_vault_id() returns text
language sql stable security invoker set search_path = ''
as $$
  select case when t ~ '^[0-9a-f]{64}$'
    then encode(sha256(convert_to(t, 'UTF8')), 'hex') end
  from (select nullif(current_setting('request.headers', true), '')::json ->> 'x-vault-token' as t) h
$$;
revoke all on function private.request_vault_id() from public;
grant execute on function private.request_vault_id() to anon;

create policy "read own vault" on public.vaults for select to anon
  using (id = (select private.request_vault_id()));
create policy "create own vault" on public.vaults for insert to anon
  with check (id = (select private.request_vault_id()));
create policy "update own vault" on public.vaults for update to anon
  using (id = (select private.request_vault_id()))
  with check (id = (select private.request_vault_id()));
create policy "delete own vault" on public.vaults for delete to anon
  using (id = (select private.request_vault_id()));

-- version ต้องเพิ่มทีละ 1 เพื่อไม่ให้เครื่องหนึ่งเขียนทับอีกเครื่องโดยไม่รู้ตัว
create function private.touch_vault() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.version <> old.version + 1 then
    raise exception 'version must increase by one' using errcode = '40001';
  end if;
  new.updated_at := now();
  return new;
end
$$;
revoke all on function private.touch_vault() from public;

create trigger touch_vault before update on public.vaults
  for each row execute function private.touch_vault();
