import { supabase } from "@/integrations/supabase/client";
import { keepExistingYears, type HistoryMark } from "./history";
import { fetchMarksForStudents } from "./queries";
import { chunk } from "./school";

/** Batch-saves historical marks; marks already on record keep their original academic year. */
export async function saveHistoryMarks(marks: HistoryMark[]): Promise<number> {
  if (!marks.length) return 0;
  const existing = await fetchMarksForStudents([...new Set(marks.map((m) => m.student_id))]);
  const rows = keepExistingYears(marks, existing);
  for (const part of chunk(rows, 500)) {
    const { error } = await supabase.from("marks").upsert(part, { onConflict: "student_id,subject_id,grade,semester" });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}

export async function deleteMarks(ids: string[]): Promise<void> {
  for (const part of chunk(ids, 200)) {
    const { error } = await supabase.from("marks").delete().in("id", part);
    if (error) throw new Error(error.message);
  }
}
