CREATE OR REPLACE FUNCTION public.submit_registration(_full_name text, _gender text, _date_of_birth date DEFAULT NULL, _grade integer DEFAULT 9, _stream text DEFAULT NULL, _phone text DEFAULT '', _guardian_name text DEFAULT '', _previous_school text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text := regexp_replace(trim(coalesce(_full_name,'')), '\s+', ' ', 'g'); new_id uuid;
BEGIN
 IF NOT public.registration_is_open() THEN RAISE EXCEPTION 'Registration is closed'; END IF;
 IF length(n) < 5 OR length(n) > 120 THEN RAISE EXCEPTION 'Enter the full name (name, father and grandfather)'; END IF;
 IF _gender IS NULL OR _gender NOT IN ('M','F') THEN RAISE EXCEPTION 'Choose Male or Female'; END IF;
 IF _grade IS NULL OR _grade NOT BETWEEN 9 AND 12 THEN RAISE EXCEPTION 'Choose a grade from 9 to 12'; END IF;
 IF _date_of_birth IS NOT NULL AND (_date_of_birth < DATE '1980-01-01' OR _date_of_birth > current_date) THEN RAISE EXCEPTION 'Check the date of birth'; END IF;
 IF (SELECT count(*) FROM public.student_registrations WHERE status='pending') >= 2000 THEN RAISE EXCEPTION 'Registration is busy. Please contact the school office.'; END IF;
 IF EXISTS(SELECT 1 FROM public.student_registrations r WHERE r.status='pending' AND lower(r.full_name)=lower(n) AND r.grade=_grade) THEN RAISE EXCEPTION 'This registration was already received'; END IF;
 INSERT INTO public.student_registrations(full_name,gender,date_of_birth,grade,stream,phone,guardian_name,previous_school,academic_year)
 VALUES(n,_gender,_date_of_birth,_grade,CASE WHEN _grade>=11 AND _stream IN ('natural','social') THEN _stream ELSE NULL END,nullif(left(trim(coalesce(_phone,'')),40),''),nullif(left(trim(coalesce(_guardian_name,'')),120),''),nullif(left(trim(coalesce(_previous_school,'')),160),''),public.current_school_year()) RETURNING id INTO new_id;
 RETURN new_id;
END $$;