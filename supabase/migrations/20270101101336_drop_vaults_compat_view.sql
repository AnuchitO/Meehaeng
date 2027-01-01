-- เว็บใช้ encrypted_user_data แล้ว ไม่ต้องมีชื่อเก่าอีก
drop view public.vaults;
notify pgrst, 'reload schema';
