import { createServerFn } from "@tanstack/react-start";
import { computeClassResults, computeTranscript, publishedMarks, rankTranscript, reportCards, studentVisibleMarks, type ReportCard, type Transcript } from "./results";
import { grade12PortalStage, logoStyle, type LogoStyle } from "./documents";
import { fetchAll, subjectsFor, type Mark, type Student } from "./school";

export type PortalResult =
  | {
      ok: true;
      card: ReportCard;
      published: { sem1: boolean; sem2: boolean };
      pastYears: { grade: number; annualAverage: number }[];
      cumulativeAverage: number | null;
      transcript: Transcript;
      enrollment: { admission_number: string | null; date_of_birth: string | null; admission_date: string | null };
      verificationToken: string;
      photoUrl: string | null;
      school: { name: string; local: string; principal: string; registrar: string; logo: LogoStyle };
    }
  | { ok: false; error: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Student portal: Student ID + result password -> that student's own published results only. */
export const getMyResult = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; password: string }) => ({
    code: String(d?.code ?? "").trim().slice(0, 40),
    password: String(d?.password ?? "").trim().toUpperCase().slice(0, 40),
  }))
  .handler(async ({ data }): Promise<PortalResult> => {
    const wrong = async (): Promise<PortalResult> => {
      await sleep(500);
      return { ok: false, error: "Wrong Student ID or password" };
    };
    if (!data.code || !data.password) return wrong();
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    const { data: checked, error: checkError } = await db.rpc("check_student_login", { _code: data.code, _password: data.password });
    if (checkError) return { ok: false, error: "Sign-in is temporarily unavailable. Please try again later." };
    const check = checked?.[0];
    if (check?.locked_until) {
      await sleep(500);
      const minutes = Math.max(1, Math.ceil((new Date(check.locked_until).getTime() - Date.now()) / 60000));
      return { ok: false, error: `Student sign-in temporarily locked. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
    }
    if (!check?.authorized || !check.student_id) return wrong();
    const { data: student, error: studentError } = await db.from("students").select("*").eq("id", check.student_id).maybeSingle();
    if (studentError || !student) return wrong();

    const [{ data: settings }, { data: subjects }, effectiveYear] = await Promise.all([
      db.from("school_settings").select("*").eq("id", 1).maybeSingle(),
      db.from("subjects").select("*").order("sort_order"),
      db.rpc("current_school_year"),
    ]);
    if (effectiveYear.error) return { ok: false, error: "Results are temporarily unavailable." };
    const year = effectiveYear.data ?? settings?.current_academic_year ?? "";
    const resultYear = student.academic_year || year;
    const passMark = Number(settings?.pass_mark ?? 50);

    let classQ = db.from("students").select("*").eq("grade", student.grade).eq("section", student.section).eq("academic_year", resultYear).neq("status", "transferred");
    if (student.grade >= 11 && student.stream) classQ = classQ.eq("stream", student.stream);
    const { data: classmates } = await classQ;
    const mates = (classmates ?? []) as Student[];
    const ids = mates.map((s) => s.id);

    const { data: subs } = await db
      .from("result_submissions")
      .select("semester")
      .eq("grade", student.grade)
      .eq("section", student.section)
      .eq("academic_year", resultYear)
      .eq("status", "approved");
    const published = { sem1: !!subs?.some((s) => s.semester === 1), sem2: !!subs?.some((s) => s.semester === 2) };

    // Every grade's marks for the class: this year's feed the report card, earlier ones the per-grade ranks.
    const allClassMarks = ids.length
      ? await fetchAll<Mark>((f, t) => db.from("marks").select("*").in("student_id", ids).order("id").range(f, t))
      : [];
    const classMarks = allClassMarks.filter((m) => m.grade === student.grade && m.academic_year === resultYear);

    const allSubjects = subjects ?? [];
    const classSubjects = subjectsFor(allSubjects, student.grade, student.grade >= 11 ? student.stream : null);
    const rows = computeClassResults(mates, classSubjects, publishedMarks(classMarks, student.grade, published), student.grade, passMark);
    const cards = reportCards(rows, classSubjects, passMark, resultYear);
    const card = cards.find((c) => c.student.id === student.id);
    if (!card) return wrong();

    const { data: approvals, error: approvalsError } = await db.from("result_submissions").select("grade,semester,academic_year").eq("section", student.section).eq("status", "approved").order("grade").limit(1000);
    if (approvalsError) return { ok: false, error: "Results are temporarily unavailable." };
    const approved = new Set((approvals ?? []).map((a) => `${a.grade}|${a.semester}|${a.academic_year}`));
    // Grade 12 students receive their 4-year transcript only once Semester II is published.
    const transcriptReady = student.grade < 12 || grade12PortalStage(published) === "transcript";
    const visible = transcriptReady ? studentVisibleMarks(allClassMarks, student.grade, resultYear, approved) : [];
    const transcript = rankTranscript(
      computeTranscript(student, allSubjects, visible.filter((m) => m.student_id === student.id)),
      student as Student, mates, allSubjects, visible,
    );
    const pastYears = transcript.years
      .filter((y) => y.grade < student.grade && y.annualAverage !== null)
      .flatMap((y) => y.annualAverage === null ? [] : [{ grade: y.grade, annualAverage: y.annualAverage }]);

    let photoUrl: string | null = null;
    if (student.photo_path) {
      const { data: photo } = await db.storage.from("student-photos").createSignedUrl(student.photo_path, 3600);
      if (photo?.signedUrl) {
        const storagePath = photo.signedUrl.indexOf("/storage/v1/");
        photoUrl = storagePath >= 0 ? `${import.meta.env["VITE_SUPABASE_URL"]}${photo.signedUrl.slice(storagePath)}` : photo.signedUrl;
      }
    }

    return {
      ok: true,
      card,
      published,
      pastYears,
      cumulativeAverage: transcript.cumulativeAverage,
      transcript,
      enrollment: { admission_number: student.admission_number, date_of_birth: student.date_of_birth, admission_date: student.admission_date },
      verificationToken: student.verification_token,
      photoUrl,
      school: {
        name: settings?.school_name ?? "Burka Harbu Special Secondary School",
        local: settings?.school_name_local ?? "",
        principal: settings?.principal_name ?? "",
        registrar: settings?.registrar_name ?? "",
        logo: logoStyle(settings?.document_logo),
      },
    };
  });
