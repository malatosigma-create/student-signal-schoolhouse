create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
comment on table public.import_student_logins is 'DEPRECATED: import staging, emptied after the student result passwords were restored';
comment on column public.teachers.legacy_user_id is 'Original staff account id from the previous project';