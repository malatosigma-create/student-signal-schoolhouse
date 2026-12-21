import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const myTeachingQuery = queryOptions({
  queryKey: ["my-teaching"],
  queryFn: async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return [];
    const { data, error } = await supabase.from("teacher_classes")
      .select("id,grade,section,is_homeroom,teacher_subjects(subject_id),teachers!inner(user_id)")
      .eq("teachers.user_id", auth.user.id).order("grade").order("section");
    if (error) throw error;
    return data ?? [];
  },
});
export const subjectSubmissionsQuery = (year: string) => queryOptions({
  queryKey: ["subject-submissions", year], enabled: !!year,
  queryFn: async () => {
    const { data, error } = await supabase.from("subject_submissions").select("*").eq("academic_year", year);
    if (error) throw error;
    return data ?? [];
  },
});

export function assignedSubjectIds(classes: { grade: number; section: string; teacher_subjects: { subject_id: string }[] }[], grade: number, section: string) {
  return new Set(classes.filter((c) => c.grade === grade && c.section === section).flatMap((c) => c.teacher_subjects.map((s) => s.subject_id)));
}
