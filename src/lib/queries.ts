import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { chunk, fetchAll, type Mark, type Student } from "./school";

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  refetchInterval: 60_000,
  queryFn: async () => {
    const [{ data, error }, year] = await Promise.all([
      supabase.from("school_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.rpc("current_school_year"),
    ]);
    if (error) throw error;
    if (year.error) throw year.error;
    return data ? { ...data, current_academic_year: year.data ?? data.current_academic_year } : null;
  },
});

export const subjectsQuery = queryOptions({
  queryKey: ["subjects"],
  queryFn: async () => {
    const { data, error } = await supabase.from("subjects").select("*").order("sort_order");
    if (error) throw error;
    return data ?? [];
  },
});

export const studentsQuery = queryOptions({
  queryKey: ["students"],
  queryFn: () =>
    fetchAll<Student>((from, to) =>
      supabase.from("students").select("*").order("grade").order("section").order("full_name").range(from, to),
    ),
});

export async function fetchMarksForStudents(studentIds: string[], grade?: number): Promise<Mark[]> {
  const out: Mark[] = [];
  for (const ids of chunk(studentIds, 80)) {
    const rows = await fetchAll<Mark>((from, to) => {
      let q = supabase.from("marks").select("*").in("student_id", ids);
      if (grade) q = q.eq("grade", grade);
      return q.order("id").range(from, to);
    });
    out.push(...rows);
  }
  return out;
}

export function useClassMarks(studentIds: string[], grade: number, academicYear?: string) {
  return useQuery({
    queryKey: ["marks", "class", grade, academicYear, studentIds],
    queryFn: async () => {
      const marks = await fetchMarksForStudents(studentIds, grade);
      return academicYear === undefined ? marks : marks.filter((m) => m.academic_year === academicYear);
    },
    enabled: studentIds.length > 0,
  });
}

export function usePhotoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["photo", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("student-photos").createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export const cumulativeQuery = queryOptions({
  queryKey: ["cumulative"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("cumulative_averages");
    if (error) throw error;
    return new Map((data ?? []).map((r) => [r.student_id, { avg: Number(r.cumulative_average), years: r.years_count }]));
  },
});

export type ClassRef = { grade: number; section: string };

/** Classes assigned to the signed-in teacher. */
export const myClassesQuery = queryOptions({
  queryKey: ["my-classes"],
  queryFn: async (): Promise<ClassRef[]> => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return [];
    const { data, error } = await supabase
      .from("teacher_classes")
      .select("grade, section, teachers!inner(user_id)")
      .eq("teachers.user_id", u.user.id)
      .order("grade")
      .order("section");
    if (error) throw error;
    return (data ?? []).map((r) => ({ grade: r.grade, section: r.section }));
  },
});

export const submissionsQuery = (academicYear: string) =>
  queryOptions({
    queryKey: ["submissions", academicYear],
    enabled: !!academicYear,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("result_submissions")
        .select("*")
        .eq("academic_year", academicYear)
        .order("submitted_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

/** Closing-year enrollments preserved when students move up a grade. */
export const enrollmentsQuery = queryOptions({
  queryKey: ["enrollments"],
  queryFn: () => fetchAll((from, to) => supabase.from("student_enrollments").select("*").order("id").range(from, to)),
});

export function studentsInYear(students: Student[], enrollments: { student_id: string; academic_year: string; grade: number; section: string; stream: string | null; status: string }[], year: string): Student[] {
  const records = new Map(enrollments.filter((e) => e.academic_year === year).map((e) => [e.student_id, e]));
  return students.flatMap((s) => {
    const record = records.get(s.id);
    return record ? [{ ...s, academic_year: year, grade: record.grade, section: record.section, stream: record.stream, status: record.status }]
      : s.academic_year === year ? [s] : [];
  });
}
export function availableYears(students: Student[], enrollments: { academic_year: string }[], current: string): string[] {
  return [...new Set([current, ...students.map((s) => s.academic_year), ...enrollments.map((e) => e.academic_year)].filter(Boolean))].sort().reverse();
}
