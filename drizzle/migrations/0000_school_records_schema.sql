-- ==== 0000_school_records_schema
create type public.app_role as enum ('admin', 'registrar', 'teacher');

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- Roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;

create policy "Own profile readable" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Own profile editable" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Read own roles or admin reads all" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins grant roles" on public.user_roles for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins revoke roles" on public.user_roles for delete to authenticated
  using (public.has_role(auth.uid(), 'admin') and user_id <> auth.uid());

-- New user: profile + first account becomes admin
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Updated-at helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

-- School settings (single row)
create table public.school_settings (
  id int primary key default 1 check (id = 1),
  school_name text not null default 'Burka Harbu Special Secondary School',
  school_name_local text not null default 'Mana Barumsa Addaa Burqa Harbuu Sadarkaa Lammaffaa',
  principal_name text not null default '',
  registrar_name text not null default '',
  current_academic_year text not null default '2019 E.C.',
  pass_mark numeric(5,2) not null default 50 check (pass_mark between 0 and 100),
  updated_at timestamptz not null default now()
);
grant select, update on public.school_settings to authenticated;
grant all on public.school_settings to service_role;
alter table public.school_settings enable row level security;
create policy "Staff read settings" on public.school_settings for select to authenticated
  using (public.is_staff(auth.uid()));
create policy "Admins update settings" on public.school_settings for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create trigger school_settings_touch before update on public.school_settings
  for each row execute function public.touch_updated_at();


-- Students
create table public.students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique,
  full_name text not null,
  gender text not null check (gender in ('M', 'F')),
  date_of_birth date,
  admission_number text,
  admission_date date,
  photo_path text,
  grade int not null check (grade between 9 and 12),
  section text not null default 'A',
  stream text check (stream in ('natural', 'social')),
  academic_year text not null default '',
  status text not null default 'active' check (status in ('active', 'graduated', 'transferred')),
  verification_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index students_class_idx on public.students (grade, section, stream);
grant select, insert, update, delete on public.students to authenticated;
grant all on public.students to service_role;
alter table public.students enable row level security;
create policy "Staff read students" on public.students for select to authenticated using (public.is_staff(auth.uid()));
create policy "Staff add students" on public.students for insert to authenticated with check (public.is_staff(auth.uid()));
create policy "Staff edit students" on public.students for update to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "Staff delete students" on public.students for delete to authenticated using (public.is_staff(auth.uid()));
create trigger students_touch before update on public.students
  for each row execute function public.touch_updated_at();

-- Subjects
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  grades int[] not null default '{9,10,11,12}',
  streams text[] not null default '{}',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.subjects to authenticated;
grant all on public.subjects to service_role;
alter table public.subjects enable row level security;
create policy "Staff read subjects" on public.subjects for select to authenticated using (public.is_staff(auth.uid()));
create policy "Admins add subjects" on public.subjects for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins edit subjects" on public.subjects for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete subjects" on public.subjects for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Marks
create table public.marks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  grade int not null check (grade between 9 and 12),
  semester int not null check (semester in (1, 2)),
  academic_year text not null default '',
  score numeric(5,2) not null check (score between 0 and 100),
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id, grade, semester)
);
create index marks_student_idx on public.marks (student_id, grade);
grant select, insert, update, delete on public.marks to authenticated;
grant all on public.marks to service_role;
alter table public.marks enable row level security;
create policy "Staff read marks" on public.marks for select to authenticated using (public.is_staff(auth.uid()));
create policy "Staff add marks" on public.marks for insert to authenticated with check (public.is_staff(auth.uid()));
create policy "Staff edit marks" on public.marks for update to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "Staff delete marks" on public.marks for delete to authenticated using (public.is_staff(auth.uid()));
create trigger marks_touch before update on public.marks
  for each row execute function public.touch_updated_at();

-- Cumulative averages (semester avg -> annual avg -> cumulative avg), RLS applies
create or replace function public.cumulative_averages()
returns table (student_id uuid, cumulative_average numeric, years_count int)
language sql stable security invoker set search_path = public as $$
  with sem as (
    select m.student_id, m.grade, m.semester, avg(m.score) a from public.marks m group by 1, 2, 3
  ), ann as (
    select s.student_id, s.grade, avg(s.a) a from sem s group by 1, 2
  )
  select ann.student_id, round(avg(ann.a), 2), count(*)::int from ann group by 1
$$;
grant execute on function public.cumulative_averages() to authenticated;

-- Public transcript verification: only minimal fields for a valid token
create or replace function public.verify_transcript(_token uuid)
returns table (
  full_name text, student_code text, gender text, status text, stream text,
  grades_covered int[], cumulative_average numeric, school_name text
)
language sql stable security definer set search_path = public as $$
  with st as (select * from public.students where verification_token = _token),
  sem as (
    select m.grade, m.semester, avg(m.score) a from public.marks m join st on st.id = m.student_id group by 1, 2
  ), ann as (select grade, avg(a) a from sem group by 1)
  select st.full_name, st.student_code, st.gender, st.status, st.stream,
    coalesce((select array_agg(grade order by grade) from ann), '{}'),
    (select round(avg(a), 2) from ann),
    (select school_name from public.school_settings where id = 1)
  from st
$$;
revoke all on function public.verify_transcript(uuid) from public;
grant execute on function public.verify_transcript(uuid) to anon, authenticated;

-- ==== 0001_student_photo_access
create policy "Staff view student photos" on storage.objects for select to authenticated
  using (bucket_id = 'student-photos' and public.is_staff(auth.uid()));
create policy "Staff upload student photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos' and public.is_staff(auth.uid()));
create policy "Staff update student photos" on storage.objects for update to authenticated
  using (bucket_id = 'student-photos' and public.is_staff(auth.uid()));
create policy "Staff delete student photos" on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos' and public.is_staff(auth.uid()));

-- ==== 0003_teachers_submissions_student_logins
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'registrar'))
$$;

-- Teachers
CREATE TABLE public.teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  username text UNIQUE,
  user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT ALL ON public.teachers TO service_role;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  grade int NOT NULL CHECK (grade BETWEEN 9 AND 12),
  section text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, grade, section)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_classes TO authenticated;
GRANT ALL ON public.teacher_classes TO service_role;
ALTER TABLE public.teacher_classes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_teacher_of(_user_id uuid, _grade int, _section text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_classes tc
    JOIN public.teachers t ON t.id = tc.teacher_id
    WHERE t.user_id = _user_id AND tc.grade = _grade AND tc.section = _section
  ) AND public.has_role(_user_id, 'teacher')
$$;

CREATE POLICY "Admins manage teachers" ON public.teachers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Staff read teachers" ON public.teachers FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) OR user_id = auth.uid());
CREATE POLICY "Admins manage teacher classes" ON public.teacher_classes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Read teacher classes" ON public.teacher_classes FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) OR EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = teacher_id AND t.user_id = auth.uid()));

-- Result submissions (teacher -> admin)
CREATE TABLE public.result_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade int NOT NULL CHECK (grade BETWEEN 9 AND 12),
  section text NOT NULL,
  semester int NOT NULL CHECK (semester IN (1, 2)),
  academic_year text NOT NULL,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'returned')),
  note text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  submitted_by uuid,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (grade, section, semester, academic_year)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.result_submissions TO authenticated;
GRANT ALL ON public.result_submissions TO service_role;
ALTER TABLE public.result_submissions ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER result_submissions_touch BEFORE UPDATE ON public.result_submissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "Staff read submissions" ON public.result_submissions FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) OR public.is_teacher_of(auth.uid(), grade, section));
CREATE POLICY "Admins manage submissions" ON public.result_submissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers send results" ON public.result_submissions FOR INSERT TO authenticated
  WITH CHECK (public.is_teacher_of(auth.uid(), grade, section) AND status = 'submitted' AND submitted_by = auth.uid());
CREATE POLICY "Teachers resend returned results" ON public.result_submissions FOR UPDATE TO authenticated
  USING (public.is_teacher_of(auth.uid(), grade, section) AND status = 'returned')
  WITH CHECK (public.is_teacher_of(auth.uid(), grade, section) AND status = 'submitted' AND submitted_by = auth.uid());

-- Teacher access to students and marks
CREATE OR REPLACE FUNCTION public.teacher_reads_marks(_user_id uuid, _student_id uuid, _grade int)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = _student_id AND s.grade = _grade AND public.is_teacher_of(_user_id, s.grade, s.section)
  )
$$;

CREATE OR REPLACE FUNCTION public.teacher_can_mark(_user_id uuid, _student_id uuid, _grade int, _semester int)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = _student_id AND s.grade = _grade AND public.is_teacher_of(_user_id, s.grade, s.section)
      AND NOT EXISTS (
        SELECT 1 FROM public.result_submissions r
        WHERE r.grade = s.grade AND r.section = s.section AND r.semester = _semester
          AND r.academic_year = (SELECT current_academic_year FROM public.school_settings WHERE id = 1)
          AND r.status IN ('submitted', 'approved')
      )
  )
$$;

CREATE POLICY "Teachers read class students" ON public.students FOR SELECT TO authenticated
  USING (public.is_teacher_of(auth.uid(), grade, section));
CREATE POLICY "Teachers read class marks" ON public.marks FOR SELECT TO authenticated
  USING (public.teacher_reads_marks(auth.uid(), student_id, grade));
CREATE POLICY "Teachers add class marks" ON public.marks FOR INSERT TO authenticated
  WITH CHECK (public.teacher_can_mark(auth.uid(), student_id, grade, semester));
CREATE POLICY "Teachers edit class marks" ON public.marks FOR UPDATE TO authenticated
  USING (public.teacher_can_mark(auth.uid(), student_id, grade, semester))
  WITH CHECK (public.teacher_can_mark(auth.uid(), student_id, grade, semester));
CREATE POLICY "Teachers delete class marks" ON public.marks FOR DELETE TO authenticated
  USING (public.teacher_can_mark(auth.uid(), student_id, grade, semester));
CREATE POLICY "Teachers read subjects" ON public.subjects FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'teacher'));
CREATE POLICY "Teachers read settings" ON public.school_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'teacher'));

-- Student result logins
CREATE OR REPLACE FUNCTION public.gen_student_password()
RETURNS text LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  result text := '';
  i int;
BEGIN
  FOR i IN 0..5 LOOP
    result := result || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  END LOOP;
  RETURN result;
END;
$$;

CREATE TABLE public.student_logins (
  student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  password text NOT NULL DEFAULT public.gen_student_password(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.student_logins TO authenticated;
GRANT ALL ON public.student_logins TO service_role;
ALTER TABLE public.student_logins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read student logins" ON public.student_logins FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins reset student logins" ON public.student_logins FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER student_logins_touch BEFORE UPDATE ON public.student_logins
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_student()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.student_logins (student_id) VALUES (NEW.id) ON CONFLICT (student_id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_student_created AFTER INSERT ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_student();

INSERT INTO public.student_logins (student_id) SELECT id FROM public.students ON CONFLICT DO NOTHING;

-- ==== 0004_student_lockout_and_automatic_school_year
ALTER TABLE public.student_logins ADD COLUMN failed_attempts integer NOT NULL DEFAULT 0, ADD COLUMN locked_until timestamptz;
CREATE OR REPLACE FUNCTION public.check_student_login(_code text, _password text)
RETURNS TABLE(student_id uuid, authorized boolean, locked_until timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rec public.student_logins%ROWTYPE; sid uuid; failures integer; until_time timestamptz;
BEGIN
  SELECT s.id INTO sid FROM public.students s WHERE upper(s.student_code) = upper(trim(_code)) AND s.status <> 'transferred' LIMIT 1;
  IF sid IS NULL THEN RETURN QUERY SELECT NULL::uuid, false, NULL::timestamptz; RETURN; END IF;
  SELECT l.* INTO rec FROM public.student_logins l WHERE l.student_id = sid FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid, false, NULL::timestamptz; RETURN; END IF;
  IF rec.locked_until > clock_timestamp() THEN RETURN QUERY SELECT NULL::uuid, false, rec.locked_until; RETURN; END IF;
  failures := CASE WHEN rec.locked_until IS NOT NULL THEN 0 ELSE rec.failed_attempts END;
  IF upper(rec.password) = upper(trim(_password)) AND length(trim(_password)) > 0 THEN
    UPDATE public.student_logins l SET failed_attempts = 0, locked_until = NULL WHERE l.student_id = sid;
    RETURN QUERY SELECT sid, true, NULL::timestamptz; RETURN;
  END IF;
  failures := failures + 1;
  until_time := CASE WHEN failures >= 5 THEN clock_timestamp() + interval '15 minutes' ELSE NULL END;
  UPDATE public.student_logins l SET failed_attempts = failures, locked_until = until_time WHERE l.student_id = sid;
  RETURN QUERY SELECT NULL::uuid, false, until_time;
END $$;
REVOKE ALL ON FUNCTION public.check_student_login(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_student_login(text,text) TO service_role;

ALTER TABLE public.school_settings ADD COLUMN automatic_academic_year boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.ethiopian_academic_year(_date date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (extract(year from _date)::int - CASE WHEN _date >= make_date(extract(year from _date)::int, 9, CASE WHEN extract(year from _date)::int % 4 = 3 THEN 12 ELSE 11 END) THEN 7 ELSE 8 END)::text || ' E.C.'
$$;
REVOKE ALL ON FUNCTION public.ethiopian_academic_year(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ethiopian_academic_year(date) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.current_school_year()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN automatic_academic_year THEN public.ethiopian_academic_year((now() AT TIME ZONE 'Africa/Addis_Ababa')::date) ELSE current_academic_year END FROM public.school_settings WHERE id = 1
$$;
REVOKE ALL ON FUNCTION public.current_school_year() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_school_year() TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.teacher_can_mark(_user_id uuid, _student_id uuid, _grade int, _semester int)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = _student_id AND s.grade = _grade AND public.is_teacher_of(_user_id,s.grade,s.section)
 AND NOT EXISTS (SELECT 1 FROM public.result_submissions r WHERE r.grade=s.grade AND r.section=s.section AND r.semester=_semester AND r.academic_year=public.current_school_year() AND r.status IN ('submitted','approved')))
$$;
ALTER POLICY "Teachers add class marks" ON public.marks WITH CHECK (academic_year = public.current_school_year() AND public.teacher_can_mark(auth.uid(),student_id,grade,semester));
ALTER POLICY "Teachers edit class marks" ON public.marks USING (academic_year = public.current_school_year() AND public.teacher_can_mark(auth.uid(),student_id,grade,semester)) WITH CHECK (academic_year = public.current_school_year() AND public.teacher_can_mark(auth.uid(),student_id,grade,semester));
ALTER POLICY "Teachers delete class marks" ON public.marks USING (academic_year = public.current_school_year() AND public.teacher_can_mark(auth.uid(),student_id,grade,semester));

-- ==== 0005_preserve_historical_marks_and_security_checks
CREATE OR REPLACE FUNCTION public.keep_mark_academic_year() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.academic_year IS DISTINCT FROM OLD.academic_year THEN RAISE EXCEPTION 'Historical marks cannot be moved to a different academic year. Select their original year to edit them.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER preserve_mark_academic_year BEFORE UPDATE ON public.marks FOR EACH ROW EXECUTE FUNCTION public.keep_mark_academic_year();

DO $$
DECLARE
  sid uuid; code text := 'BH-SECURITY-' || gen_random_uuid()::text;
  check_result record; n int; original_time timestamptz;
BEGIN
  BEGIN
    INSERT INTO public.students(student_code,full_name,gender,grade,section,academic_year)
    VALUES(code,'Temporary security regression fixture','M',9,'TEST','2019 E.C.') RETURNING id INTO sid;
    UPDATE public.student_logins SET password = 'TESTONLY', failed_attempts=0, locked_until=NULL WHERE student_id=sid;
    FOR n IN 1..4 LOOP
      SELECT * INTO check_result FROM public.check_student_login(code,'WRONG');
      IF check_result.authorized OR check_result.locked_until IS NOT NULL THEN RAISE EXCEPTION 'Locked before five failures'; END IF;
    END LOOP;
    original_time := clock_timestamp();
    SELECT * INTO check_result FROM public.check_student_login(code,'WRONG');
    IF check_result.authorized OR check_result.locked_until IS NULL OR check_result.locked_until < original_time + interval '15 minutes' OR check_result.locked_until > clock_timestamp() + interval '15 minutes' THEN RAISE EXCEPTION 'Fifth failure did not start a fifteen-minute lockout'; END IF;
    SELECT * INTO check_result FROM public.check_student_login(code,'TESTONLY');
    IF check_result.authorized OR check_result.student_id IS NOT NULL THEN RAISE EXCEPTION 'Correct password bypassed lockout'; END IF;
    SELECT locked_until INTO original_time FROM public.student_logins WHERE student_id=sid;
    PERFORM public.check_student_login(code,'WRONG');
    IF (SELECT locked_until FROM public.student_logins WHERE student_id=sid) <> original_time THEN RAISE EXCEPTION 'Locked attempts extended expiry'; END IF;
    UPDATE public.student_logins SET locked_until=clock_timestamp()-interval '1 second' WHERE student_id=sid;
    SELECT * INTO check_result FROM public.check_student_login(code,'TESTONLY');
    IF NOT check_result.authorized OR check_result.student_id <> sid OR (SELECT failed_attempts FROM public.student_logins WHERE student_id=sid) <> 0 THEN RAISE EXCEPTION 'Expired lock did not reset on successful login'; END IF;
    PERFORM public.check_student_login(code,'WRONG');
    PERFORM public.check_student_login(code,'TESTONLY');
    IF (SELECT failed_attempts FROM public.student_logins WHERE student_id=sid) <> 0 THEN RAISE EXCEPTION 'Successful login did not clear failures'; END IF;
    IF has_function_privilege('anon','public.check_student_login(text,text)','EXECUTE') OR has_function_privilege('authenticated','public.check_student_login(text,text)','EXECUTE') THEN RAISE EXCEPTION 'Private login check is publicly callable'; END IF;
    IF public.ethiopian_academic_year('2027-09-11') <> '2019 E.C.' OR public.ethiopian_academic_year('2027-09-12') <> '2020 E.C.' THEN RAISE EXCEPTION 'Incorrect Ethiopian New Year boundary'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Regression checks passed; discard fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'Student lockout and calendar regression checks passed; all fixtures rolled back';
  END;
END $$;

-- ==== 0006_subject_teacher_homeroom_workflow
ALTER TABLE public.teacher_classes ADD COLUMN is_homeroom boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX one_homeroom_per_class ON public.teacher_classes(grade,section) WHERE is_homeroom;
CREATE TABLE public.teacher_subjects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.teacher_classes(id) ON DELETE CASCADE, subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE, UNIQUE(class_id,subject_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.teacher_subjects TO authenticated;
GRANT ALL ON public.teacher_subjects TO service_role;
ALTER TABLE public.teacher_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin manages subject assignments" ON public.teacher_subjects FOR ALL TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE POLICY "Teachers read class assignments" ON public.teacher_subjects FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.teacher_classes c WHERE c.id=class_id AND public.is_teacher_of(auth.uid(),c.grade,c.section)) OR public.is_staff(auth.uid()));
CREATE TABLE public.subject_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), grade integer NOT NULL, section text NOT NULL, semester integer NOT NULL CHECK(semester IN(1,2)), academic_year text NOT NULL, subject_id uuid NOT NULL REFERENCES public.subjects(id), status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','accepted','returned')), note text NOT NULL DEFAULT '', review_note text NOT NULL DEFAULT '', submitted_by uuid, submitted_at timestamptz NOT NULL DEFAULT now(), UNIQUE(grade,section,semester,academic_year,subject_id));
GRANT SELECT ON public.subject_submissions TO authenticated;
GRANT ALL ON public.subject_submissions TO service_role;
ALTER TABLE public.subject_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read subject workflow" ON public.subject_submissions FOR SELECT TO authenticated USING(public.is_staff(auth.uid()) OR public.is_teacher_of(auth.uid(),grade,section));
CREATE FUNCTION public.is_homeroom(_uid uuid,_grade integer,_section text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role(_uid,'teacher') AND EXISTS(SELECT 1 FROM public.teacher_classes c JOIN public.teachers t ON t.id=c.teacher_id WHERE t.user_id=_uid AND c.grade=_grade AND c.section=_section AND c.is_homeroom) $$;
CREATE FUNCTION public.teaches_subject(_uid uuid,_grade integer,_section text,_subject uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role(_uid,'teacher') AND EXISTS(SELECT 1 FROM public.teacher_subjects a JOIN public.teacher_classes c ON c.id=a.class_id JOIN public.teachers t ON t.id=c.teacher_id WHERE t.user_id=_uid AND c.grade=_grade AND c.section=_section AND a.subject_id=_subject) $$;
CREATE FUNCTION public.teacher_subject_can_mark(_uid uuid,_student uuid,_grade integer,_semester integer,_subject uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.students s WHERE s.id=_student AND s.grade=_grade AND s.academic_year=public.current_school_year() AND public.teaches_subject(_uid,_grade,s.section,_subject) AND NOT EXISTS(SELECT 1 FROM public.result_submissions r WHERE r.grade=_grade AND r.section=s.section AND r.semester=_semester AND r.academic_year=s.academic_year AND r.status IN('submitted','approved')) AND NOT EXISTS(SELECT 1 FROM public.subject_submissions r WHERE r.grade=_grade AND r.section=s.section AND r.semester=_semester AND r.academic_year=s.academic_year AND r.subject_id=_subject AND r.status IN('submitted','accepted'))) $$;
CREATE OR REPLACE FUNCTION public.teacher_reads_marks(_user_id uuid,_student_id uuid,_grade integer) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.students s WHERE s.id=_student_id AND public.is_homeroom(_user_id,_grade,s.section)) $$;
DROP POLICY "Teachers read class marks" ON public.marks;
CREATE POLICY "Teachers read assigned subject marks" ON public.marks FOR SELECT TO authenticated USING(public.teacher_reads_marks(auth.uid(),student_id,grade) OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=student_id AND public.teaches_subject(auth.uid(),grade,s.section,subject_id)));
DROP POLICY "Teachers add class marks" ON public.marks;
DROP POLICY "Teachers edit class marks" ON public.marks;
DROP POLICY "Teachers delete class marks" ON public.marks;
CREATE POLICY "Teachers add subject marks" ON public.marks FOR INSERT TO authenticated WITH CHECK(public.teacher_subject_can_mark(auth.uid(),student_id,grade,semester,subject_id));
CREATE POLICY "Teachers edit subject marks" ON public.marks FOR UPDATE TO authenticated USING(public.teacher_subject_can_mark(auth.uid(),student_id,grade,semester,subject_id)) WITH CHECK(public.teacher_subject_can_mark(auth.uid(),student_id,grade,semester,subject_id));
CREATE POLICY "Teachers delete subject marks" ON public.marks FOR DELETE TO authenticated USING(public.teacher_subject_can_mark(auth.uid(),student_id,grade,semester,subject_id));
DROP POLICY "Teachers send results" ON public.result_submissions;
DROP POLICY "Teachers resend returned results" ON public.result_submissions;
CREATE FUNCTION public.workflow_lock(_g integer,_s text,_sem integer,_y text) RETURNS void LANGUAGE sql VOLATILE SET search_path=public AS $$ SELECT pg_advisory_xact_lock(hashtextextended(_g::text||'|'||_s||'|'||_sem::text||'|'||_y,0)) $$;
CREATE FUNCTION public.lock_teacher_mark_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.marks; sec text; BEGIN IF TG_OP='DELETE' THEN r:=OLD; ELSE r:=NEW; END IF; SELECT section INTO sec FROM public.students WHERE id=r.student_id; PERFORM public.workflow_lock(r.grade,sec,r.semester,r.academic_year); IF auth.uid() IS NOT NULL AND NOT public.is_staff(auth.uid()) AND NOT public.teacher_subject_can_mark(auth.uid(),r.student_id,r.grade,r.semester,r.subject_id) THEN RAISE EXCEPTION 'Subject is not assigned or marks are locked'; END IF; RETURN r; END $$;
CREATE TRIGGER lock_subject_marks BEFORE INSERT OR UPDATE OR DELETE ON public.marks FOR EACH ROW EXECUTE FUNCTION public.lock_teacher_mark_write();
CREATE FUNCTION public.subject_workflow(_grade integer,_section text,_semester integer,_subject uuid,_action text,_note text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE y text:=public.current_school_year(); uid uuid:=auth.uid(); st text; BEGIN IF uid IS NULL OR _semester NOT IN(1,2) THEN RAISE EXCEPTION 'Unauthorized'; END IF; PERFORM public.workflow_lock(_grade,_section,_semester,y); IF EXISTS(SELECT 1 FROM public.result_submissions WHERE grade=_grade AND section=_section AND semester=_semester AND academic_year=y AND status IN('submitted','approved')) THEN RAISE EXCEPTION 'Class results are locked'; END IF; SELECT status INTO st FROM public.subject_submissions WHERE grade=_grade AND section=_section AND semester=_semester AND academic_year=y AND subject_id=_subject; IF _action='submit' THEN IF NOT public.teaches_subject(uid,_grade,_section,_subject) THEN RAISE EXCEPTION 'Subject not assigned'; END IF; IF st IN('submitted','accepted') THEN RAISE EXCEPTION 'Already submitted'; END IF; IF NOT EXISTS(SELECT 1 FROM public.teacher_classes WHERE grade=_grade AND section=_section AND is_homeroom) THEN RAISE EXCEPTION 'Admin must assign a homeroom teacher first'; END IF; IF NOT EXISTS(SELECT 1 FROM public.students WHERE grade=_grade AND section=_section AND academic_year=y AND status='active') OR EXISTS(SELECT 1 FROM public.students s WHERE s.grade=_grade AND s.section=_section AND s.academic_year=y AND s.status='active' AND NOT EXISTS(SELECT 1 FROM public.marks m WHERE m.student_id=s.id AND m.subject_id=_subject AND m.grade=_grade AND m.semester=_semester AND m.academic_year=y)) THEN RAISE EXCEPTION 'Save marks for every active student first'; END IF; INSERT INTO public.subject_submissions(grade,section,semester,academic_year,subject_id,note,submitted_by) VALUES(_grade,_section,_semester,y,_subject,left(_note,1000),uid) ON CONFLICT(grade,section,semester,academic_year,subject_id) DO UPDATE SET status='submitted',note=excluded.note,review_note='',submitted_by=uid,submitted_at=now(); ELSIF _action IN('accept','return') THEN IF NOT public.is_homeroom(uid,_grade,_section) OR st IS NULL THEN RAISE EXCEPTION 'Only the homeroom teacher can review submitted marks'; END IF; UPDATE public.subject_submissions SET status=CASE WHEN _action='accept' THEN 'accepted' ELSE 'returned' END,review_note=left(_note,1000) WHERE grade=_grade AND section=_section AND semester=_semester AND academic_year=y AND subject_id=_subject; ELSE RAISE EXCEPTION 'Invalid action'; END IF; END $$;
CREATE FUNCTION public.forward_class_results(_grade integer,_section text,_semester integer,_note text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE y text:=public.current_school_year(); BEGIN IF NOT public.is_homeroom(auth.uid(),_grade,_section) OR _semester NOT IN(1,2) THEN RAISE EXCEPTION 'Only the homeroom teacher can forward results'; END IF; PERFORM public.workflow_lock(_grade,_section,_semester,y); IF EXISTS(SELECT 1 FROM public.result_submissions WHERE grade=_grade AND section=_section AND semester=_semester AND academic_year=y AND status IN('submitted','approved')) THEN RAISE EXCEPTION 'Already forwarded'; END IF; IF NOT EXISTS(SELECT 1 FROM public.students WHERE grade=_grade AND section=_section AND academic_year=y AND status='active') OR EXISTS(SELECT 1 FROM public.students s CROSS JOIN public.subjects sub WHERE s.grade=_grade AND s.section=_section AND s.academic_year=y AND s.status='active' AND _grade=ANY(sub.grades) AND (cardinality(sub.streams)=0 OR s.stream=ANY(sub.streams)) AND (NOT EXISTS(SELECT 1 FROM public.subject_submissions r WHERE r.grade=_grade AND r.section=_section AND r.semester=_semester AND r.academic_year=y AND r.subject_id=sub.id AND r.status='accepted') OR NOT EXISTS(SELECT 1 FROM public.marks m WHERE m.student_id=s.id AND m.subject_id=sub.id AND m.grade=_grade AND m.semester=_semester AND m.academic_year=y))) THEN RAISE EXCEPTION 'Every subject must have complete, accepted marks'; END IF; INSERT INTO public.result_submissions(grade,section,semester,academic_year,note,submitted_by) VALUES(_grade,_section,_semester,y,left(_note,1000),auth.uid()) ON CONFLICT(grade,section,semester,academic_year) DO UPDATE SET status='submitted',note=excluded.note,admin_note='',submitted_by=auth.uid(),submitted_at=now(),reviewed_at=NULL; END $$;
REVOKE ALL ON FUNCTION public.is_homeroom(uuid,integer,text), public.teaches_subject(uuid,integer,text,uuid),public.teacher_subject_can_mark(uuid,uuid,integer,integer,uuid),public.workflow_lock(integer,text,integer,text),public.subject_workflow(integer,text,integer,uuid,text,text),public.forward_class_results(integer,text,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_homeroom(uuid,integer,text),public.teaches_subject(uuid,integer,text,uuid),public.teacher_subject_can_mark(uuid,uuid,integer,integer,uuid),public.subject_workflow(integer,text,integer,uuid,text,text),public.forward_class_results(integer,text,integer,text) TO authenticated,service_role;

-- ==== 0007_teacher_contact_information
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS contact_email text, ADD COLUMN IF NOT EXISTS qualification text;

-- ==== import support
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS legacy_user_id uuid;
CREATE INDEX IF NOT EXISTS teachers_user_id_idx ON public.teachers(user_id);
CREATE INDEX IF NOT EXISTS marks_subject_idx ON public.marks(subject_id);
CREATE INDEX IF NOT EXISTS teacher_subjects_subject_idx ON public.teacher_subjects(subject_id);
CREATE INDEX IF NOT EXISTS subject_submissions_subject_idx ON public.subject_submissions(subject_id);
CREATE TABLE public.import_student_logins (student_id uuid PRIMARY KEY, password text, updated_at timestamptz, failed_attempts integer, locked_until timestamptz);
ALTER TABLE public.import_student_logins ENABLE ROW LEVEL SECURITY;
