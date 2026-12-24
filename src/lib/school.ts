import type { Tables } from "@/integrations/supabase/types";

export type Student = Tables<"students">;
export type Subject = Tables<"subjects">;
export type Mark = Tables<"marks">;
export type SchoolSettings = Tables<"school_settings">;
export type Stream = "natural" | "social";

export const GRADES = [9, 10, 11, 12] as const;
export const SECTIONS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export const SEMESTERS = [1, 2] as const;

export const STREAM_LABEL: Record<Stream, string> = {
  natural: "Natural Science",
  social: "Social Science",
};

export function streamLabel(stream: string | null | undefined): string {
  if (stream === "natural" || stream === "social") return STREAM_LABEL[stream];
  return "General";
}

export function hasStreams(grade: number): boolean {
  return grade >= 11;
}

/** Grades 9–10 only: replaced in Grades 11–12 by Agriculture and Web Design. */
export const JUNIOR_ONLY_SUBJECTS = ["CIV", "HPE"];
/** Grades 11–12 only, both streams. */
export const SENIOR_ONLY_SUBJECTS = ["AGR", "WEB"];

export type DefaultSubject = { code: string; name: string; grades: number[]; streams: Stream[]; passMark: number };

/** The school's curriculum. Stream lists apply to Grades 11–12 only; an empty list means both streams. */
export const DEFAULT_SUBJECTS: DefaultSubject[] = [
  { code: "ENG", name: "English", grades: [9, 10, 11, 12], streams: [], passMark: 50 },
  { code: "AFO", name: "Afan Oromo", grades: [9, 10, 11, 12], streams: [], passMark: 50 },
  { code: "AMH", name: "Amharic", grades: [9, 10, 11, 12], streams: [], passMark: 50 },
  { code: "MATH", name: "Mathematics", grades: [9, 10, 11, 12], streams: [], passMark: 50 },
  { code: "PHY", name: "Physics", grades: [9, 10, 11, 12], streams: ["natural"], passMark: 50 },
  { code: "CHEM", name: "Chemistry", grades: [9, 10, 11, 12], streams: ["natural"], passMark: 50 },
  { code: "BIO", name: "Biology", grades: [9, 10, 11, 12], streams: ["natural"], passMark: 50 },
  { code: "GEO", name: "Geography", grades: [9, 10, 11, 12], streams: ["social"], passMark: 50 },
  { code: "HIST", name: "History", grades: [9, 10, 11, 12], streams: ["social"], passMark: 50 },
  { code: "ECON", name: "Economics", grades: [9, 10, 11, 12], streams: ["social"], passMark: 50 },
  { code: "ICT", name: "Information Technology", grades: [9, 10, 11, 12], streams: [], passMark: 50 },
  { code: "CIV", name: "Civics & Ethical Education", grades: [9, 10], streams: [], passMark: 50 },
  { code: "HPE", name: "Health & Physical Education", grades: [9, 10], streams: [], passMark: 50 },
  { code: "AGR", name: "Agriculture", grades: [11, 12], streams: [], passMark: 50 },
  { code: "WEB", name: "Web Design", grades: [11, 12], streams: [], passMark: 50 },
];

export function subjectAllowedInGrade(code: string, grade: number): boolean {
  const c = code.toUpperCase();
  if (JUNIOR_ONLY_SUBJECTS.includes(c)) return grade < 11;
  if (SENIOR_ONLY_SUBJECTS.includes(c)) return grade >= 11;
  return true;
}

/** Grade 11 → 12: none of the stream's core subjects may fall below 35. Other grades have no core list. */
export function promotionCoreCodes(grade: number, stream: string | null): string[] {
  if (grade !== 11) return [];
  return stream === "social" ? ["MATH", "ENG", "GEO", "HIST"] : ["MATH", "ENG", "PHY", "CHEM", "BIO"];
}

/** Subjects taught in a grade, for a stream (grades 9–10 take every subject listed for them). */
export function subjectsFor(subjects: Subject[], grade: number, stream: string | null): Subject[] {
  return subjects
    .filter((s) => s.grades.includes(grade) && subjectAllowedInGrade(s.code, grade))
    .filter((s) => {
      if (!hasStreams(grade) || !stream || s.streams.length === 0) return true;
      return s.streams.includes(stream);
    })
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function parseGender(value: unknown): "M" | "F" | null {
  const v = String(value ?? "").trim().toLowerCase();
  if (["m", "male", "dhiira", "boy"].includes(v)) return "M";
  if (["f", "female", "dhalaa", "girl"].includes(v)) return "F";
  return null;
}

export function parseStream(value: unknown): Stream | null {
  const v = String(value ?? "").trim().toLowerCase();
  if (v.startsWith("nat")) return "natural";
  if (v.startsWith("soc")) return "social";
  return null;
}

export function genderLabel(g: string) {
  return g === "F" ? "Female" : "Male";
}

export function classLabel(grade: number, section: string, stream: string | null) {
  return `Grade ${grade}${section ? ` · Section ${section}` : ""}${hasStreams(grade) && stream ? ` · ${streamLabel(stream)}` : ""}`;
}

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Reads every row past the 1000-row API page size. */
export async function fetchAll<T>(page: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return out;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Grade 11–12 stream when a class list has no Stream column: section C is Social, other sections Natural. */
export function defaultStream(grade: number, section: string): Stream | null {
  if (!hasStreams(grade)) return null;
  return section.trim().toUpperCase() === "C" ? "social" : "natural";
}
