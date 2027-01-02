-- Rerunnable database regression checks. The nested block rolls every fixture back.
DO $$
DECLARE
  sid uuid; code text := 'BH-SECURITY-' || gen_random_uuid()::text;
  check_result record; n int; original_time timestamptz;
BEGIN
  BEGIN
    INSERT INTO public.students(student_code,full_name,gender,grade,section,academic_year)
    VALUES(code,'Temporary security regression fixture','M',9,'TEST','2019 E.C.') RETURNING id INTO sid;
    UPDATE public.student_logins SET password = 'TESTONLY', failed_attempts=0, locked_until=NULL WHERE student_id=sid;
    -- Rule: the first four wrong attempts do not lock the ID.
    FOR n IN 1..4 LOOP
      SELECT * INTO check_result FROM public.check_student_login(code,'WRONG');
      IF check_result.authorized OR check_result.locked_until IS NOT NULL THEN RAISE EXCEPTION 'Locked before five failures'; END IF;
    END LOOP;
    -- Rule: the fifth failure blocks the ID for fifteen minutes.
    original_time := clock_timestamp();
    SELECT * INTO check_result FROM public.check_student_login(code,'WRONG');
    IF check_result.authorized OR check_result.locked_until IS NULL OR check_result.locked_until < original_time + interval '15 minutes' OR check_result.locked_until > clock_timestamp() + interval '15 minutes' THEN RAISE EXCEPTION 'Fifth failure did not start a fifteen-minute lockout'; END IF;
    -- Rule: even the correct password cannot bypass an active lockout.
    SELECT * INTO check_result FROM public.check_student_login(code,'TESTONLY');
    IF check_result.authorized OR check_result.student_id IS NOT NULL THEN RAISE EXCEPTION 'Correct password bypassed lockout'; END IF;
    -- Rule: locked attempts do not extend the expiry.
    SELECT locked_until INTO original_time FROM public.student_logins WHERE student_id=sid;
    PERFORM public.check_student_login(code,'WRONG');
    IF (SELECT locked_until FROM public.student_logins WHERE student_id=sid) <> original_time THEN RAISE EXCEPTION 'Locked attempts extended expiry'; END IF;
    -- Rule: expiry permits a new attempt and successful login clears the counter.
    UPDATE public.student_logins SET locked_until=clock_timestamp()-interval '1 second' WHERE student_id=sid;
    SELECT * INTO check_result FROM public.check_student_login(code,'TESTONLY');
    IF NOT check_result.authorized OR check_result.student_id <> sid OR (SELECT failed_attempts FROM public.student_logins WHERE student_id=sid) <> 0 THEN RAISE EXCEPTION 'Expired lock did not reset on successful login'; END IF;
    -- Rule: a successful login breaks a consecutive-failure streak.
    PERFORM public.check_student_login(code,'WRONG');
    PERFORM public.check_student_login(code,'TESTONLY');
    IF (SELECT failed_attempts FROM public.student_logins WHERE student_id=sid) <> 0 THEN RAISE EXCEPTION 'Successful login did not clear failures'; END IF;
    -- Rule: public and staff callers cannot use the private password check directly.
    IF has_function_privilege('anon','public.check_student_login(text,text)','EXECUTE') OR has_function_privilege('authenticated','public.check_student_login(text,text)','EXECUTE') THEN RAISE EXCEPTION 'Private login check is publicly callable'; END IF;
    -- Rule: correct Ethiopian leap-year boundary.
    IF public.ethiopian_academic_year('2027-09-11') <> '2019 E.C.' OR public.ethiopian_academic_year('2027-09-12') <> '2020 E.C.' THEN RAISE EXCEPTION 'Incorrect Ethiopian New Year boundary'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Regression checks passed; discard fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'Student lockout and calendar regression checks passed; all fixtures rolled back';
  END;
END $$;

