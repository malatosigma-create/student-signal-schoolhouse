ALTER TABLE public.school_settings ADD COLUMN registration_open boolean NOT NULL DEFAULT false;

CREATE TABLE public.student_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  academic_year text NOT NULL,
  grade integer NOT NULL,
  section text NOT NULL,
  stream text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, academic_year)
);
CREATE INDEX student_enrollments_year_class_idx ON public.student_enrollments (academic_year, grade, section);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_enrollments TO authenticated;
GRANT ALL ON public.student_enrollments TO service_role;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read year records" ON public.student_enrollments FOR SELECT TO authenticated
  USING ((select public.is_staff((select auth.uid()))) OR public.is_teacher_of((select auth.uid()), grade, section));
CREATE POLICY "Staff add year records" ON public.student_enrollments FOR INSERT TO authenticated
  WITH CHECK ((select public.is_staff((select auth.uid()))));
CREATE POLICY "Staff edit year records" ON public.student_enrollments FOR UPDATE TO authenticated
  USING ((select public.is_staff((select auth.uid())))) WITH CHECK ((select public.is_staff((select auth.uid()))));
CREATE POLICY "Staff delete year records" ON public.student_enrollments FOR DELETE TO authenticated
  USING ((select public.is_staff((select auth.uid()))));

CREATE OR REPLACE FUNCTION public.next_academic_year(_year text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN _year ~ '\d{4}'
    THEN regexp_replace(_year, '\d{4}', ((substring(_year from '\d{4}'))::int + 1)::text)
    ELSE _year END
$$;

-- Saves the closing year's record, then moves Grades 9-11 up one grade into the next year and graduates Grade 12.
CREATE OR REPLACE FUNCTION public.promote_students(_ids uuid[])
RETURNS TABLE(promoted integer, graduated integer, skipped integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  y text := public.current_school_year();
  yn integer := coalesce(substring(public.current_school_year() from '\d{4}')::int, 9999);
  total integer; p integer; g integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Only the admin or registrar can promote students';
  END IF;
  SELECT count(*) INTO total FROM public.students s WHERE s.id = ANY(_ids) AND s.status = 'active';

  INSERT INTO public.student_enrollments (student_id, academic_year, grade, section, stream, status)
  SELECT s.id, CASE WHEN s.academic_year ~ '\d{4}' THEN s.academic_year ELSE y END, s.grade, s.section, s.stream, s.status
  FROM public.students s
  WHERE s.id = ANY(_ids) AND s.status = 'active' AND coalesce(substring(s.academic_year from '\d{4}')::int, yn) <= yn
  ON CONFLICT (student_id, academic_year) DO UPDATE
    SET grade = excluded.grade, section = excluded.section, stream = excluded.stream, status = excluded.status;

  UPDATE public.students s SET status = 'graduated'
  WHERE s.id = ANY(_ids) AND s.status = 'active' AND s.grade = 12
    AND coalesce(substring(s.academic_year from '\d{4}')::int, yn) <= yn;
  GET DIAGNOSTICS g = ROW_COUNT;

  UPDATE public.students s SET
    grade = s.grade + 1,
    stream = CASE WHEN s.grade = 10 THEN (CASE WHEN upper(trim(s.section)) = 'C' THEN 'social' ELSE 'natural' END) ELSE s.stream END,
    academic_year = CASE
      WHEN s.academic_year !~ '\d{4}' THEN public.next_academic_year(y)
      WHEN substring(s.academic_year from '\d{4}')::int < yn THEN y
      ELSE public.next_academic_year(s.academic_year) END
  WHERE s.id = ANY(_ids) AND s.status = 'active' AND s.grade < 12
    AND coalesce(substring(s.academic_year from '\d{4}')::int, yn) <= yn;
  GET DIAGNOSTICS p = ROW_COUNT;

  RETURN QUERY SELECT p, g, total - p - g;
END $$;
REVOKE EXECUTE ON FUNCTION public.promote_students(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_students(uuid[]) TO authenticated, service_role;

CREATE TABLE public.student_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('M', 'F')),
  date_of_birth date,
  grade integer NOT NULL CHECK (grade BETWEEN 9 AND 12),
  stream text CHECK (stream IS NULL OR stream IN ('natural', 'social')),
  phone text,
  guardian_name text,
  previous_school text,
  academic_year text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX student_registrations_status_idx ON public.student_registrations (status, created_at DESC);
CREATE INDEX student_registrations_student_idx ON public.student_registrations (student_id);
GRANT SELECT, UPDATE, DELETE ON public.student_registrations TO authenticated;
GRANT ALL ON public.student_registrations TO service_role;
ALTER TABLE public.student_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read registrations" ON public.student_registrations FOR SELECT TO authenticated
  USING ((select public.is_staff((select auth.uid()))));
CREATE POLICY "Staff review registrations" ON public.student_registrations FOR UPDATE TO authenticated
  USING ((select public.is_staff((select auth.uid())))) WITH CHECK ((select public.is_staff((select auth.uid()))));
CREATE POLICY "Staff delete registrations" ON public.student_registrations FOR DELETE TO authenticated
  USING ((select public.is_staff((select auth.uid()))));

CREATE OR REPLACE FUNCTION public.registration_is_open()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce((SELECT registration_open FROM public.school_settings WHERE id = 1), false)
$$;
REVOKE EXECUTE ON FUNCTION public.registration_is_open() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registration_is_open() TO anon, authenticated, service_role;

-- Public registration form: accepted only while registration is open; staff review every application.
CREATE OR REPLACE FUNCTION public.submit_registration(
  _full_name text, _gender text, _date_of_birth date, _grade integer, _stream text,
  _phone text, _guardian_name text, _previous_school text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  n text := regexp_replace(trim(coalesce(_full_name, '')), '\s+', ' ', 'g');
  new_id uuid;
BEGIN
  IF NOT public.registration_is_open() THEN RAISE EXCEPTION 'Registration is closed'; END IF;
  IF length(n) < 5 OR length(n) > 120 THEN RAISE EXCEPTION 'Enter the full name (name, father and grandfather)'; END IF;
  IF _gender NOT IN ('M', 'F') THEN RAISE EXCEPTION 'Choose Male or Female'; END IF;
  IF _grade IS NULL OR _grade NOT BETWEEN 9 AND 12 THEN RAISE EXCEPTION 'Choose a grade from 9 to 12'; END IF;
  IF _date_of_birth IS NOT NULL AND (_date_of_birth < DATE '1980-01-01' OR _date_of_birth > current_date) THEN
    RAISE EXCEPTION 'Check the date of birth';
  END IF;
  IF (SELECT count(*) FROM public.student_registrations WHERE status = 'pending') >= 2000 THEN
    RAISE EXCEPTION 'Registration is busy. Please contact the school office.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.student_registrations r WHERE r.status = 'pending' AND lower(r.full_name) = lower(n) AND r.grade = _grade) THEN
    RAISE EXCEPTION 'This registration was already received';
  END IF;
  INSERT INTO public.student_registrations (full_name, gender, date_of_birth, grade, stream, phone, guardian_name, previous_school, academic_year)
  VALUES (
    n, _gender, _date_of_birth, _grade,
    CASE WHEN _grade >= 11 AND _stream IN ('natural', 'social') THEN _stream ELSE NULL END,
    nullif(left(trim(coalesce(_phone, '')), 40), ''),
    nullif(left(trim(coalesce(_guardian_name, '')), 120), ''),
    nullif(left(trim(coalesce(_previous_school, '')), 160), ''),
    public.current_school_year()
  ) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.submit_registration(text, text, date, integer, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_registration(text, text, date, integer, text, text, text, text) TO anon, authenticated, service_role;