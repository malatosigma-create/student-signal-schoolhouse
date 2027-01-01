CREATE UNIQUE INDEX student_registration_pending_name_grade ON public.student_registrations (lower(full_name), grade) WHERE status = 'pending';
CREATE OR REPLACE FUNCTION public.accept_registration(_registration uuid, _code text, _section text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.student_registrations; sid uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Only staff can accept registrations'; END IF;
 SELECT * INTO r FROM public.student_registrations WHERE id = _registration FOR UPDATE;
 IF NOT FOUND OR r.status <> 'pending' THEN RAISE EXCEPTION 'This application is no longer pending'; END IF;
 IF length(trim(coalesce(_code,''))) NOT BETWEEN 1 AND 40 OR length(trim(coalesce(_section,''))) NOT BETWEEN 1 AND 4 THEN RAISE EXCEPTION 'Enter a Student ID and section'; END IF;
 INSERT INTO public.students(student_code, full_name, gender, date_of_birth, grade, section, stream, academic_year)
 VALUES (trim(_code),r.full_name,r.gender,r.date_of_birth,r.grade,upper(trim(_section)),CASE WHEN r.grade >= 11 THEN coalesce(r.stream,CASE WHEN upper(trim(_section))='C' THEN 'social' ELSE 'natural' END) ELSE NULL END,r.academic_year)
 RETURNING id INTO sid;
 UPDATE public.student_registrations SET status='accepted', student_id=sid, reviewed_at=now() WHERE id=r.id;
 RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.accept_registration(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_registration(uuid,text,text) TO authenticated,service_role;