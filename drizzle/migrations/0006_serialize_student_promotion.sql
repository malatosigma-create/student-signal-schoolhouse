CREATE OR REPLACE FUNCTION public.promote_students(_ids uuid[]) RETURNS TABLE(promoted integer, graduated integer, skipped integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE y text := public.current_school_year(); yn integer := coalesce(substring(public.current_school_year() from '\d{4}')::int,9999); total integer; p integer; g integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Only the admin or registrar can promote students'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('student-promotion',0));
 SELECT count(*) INTO total FROM public.students s WHERE s.id=ANY(_ids) AND s.status='active';
 INSERT INTO public.student_enrollments(student_id,academic_year,grade,section,stream,status)
 SELECT s.id,CASE WHEN s.academic_year ~ '\d{4}' THEN s.academic_year ELSE y END,s.grade,s.section,s.stream,s.status FROM public.students s WHERE s.id=ANY(_ids) AND s.status='active' AND coalesce(substring(s.academic_year from '\d{4}')::int,yn)<=yn
 ON CONFLICT(student_id,academic_year) DO UPDATE SET grade=excluded.grade,section=excluded.section,stream=excluded.stream,status=excluded.status;
 UPDATE public.students s SET status='graduated' WHERE s.id=ANY(_ids) AND s.status='active' AND s.grade=12 AND coalesce(substring(s.academic_year from '\d{4}')::int,yn)<=yn;
 GET DIAGNOSTICS g=ROW_COUNT;
 UPDATE public.students s SET grade=s.grade+1,stream=CASE WHEN s.grade=10 THEN CASE WHEN upper(trim(s.section))='C' THEN 'social' ELSE 'natural' END ELSE s.stream END,
 academic_year=CASE WHEN s.academic_year !~ '\d{4}' THEN public.next_academic_year(y) WHEN substring(s.academic_year from '\d{4}')::int<yn THEN y ELSE public.next_academic_year(s.academic_year) END
 WHERE s.id=ANY(_ids) AND s.status='active' AND s.grade<12 AND coalesce(substring(s.academic_year from '\d{4}')::int,yn)<=yn;
 GET DIAGNOSTICS p=ROW_COUNT;
 RETURN QUERY SELECT p,g,total-p-g;
END $$;