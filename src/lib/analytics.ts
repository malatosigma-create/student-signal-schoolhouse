/** Role-aware analytics. All figures come from the shared grading rules in grading.ts / results.ts. */
import { GRADE_BANDS, gradeBand, mean, type GradeBand } from "./grading";
import { computeClassResults, type ClassResultRow } from "./results";
import { subjectsFor, type Mark, type Student, type Subject } from "./school";

/** Annual results for every class, each ranked within its own class. */
export function schoolResults(students: Student[], subjects: Subject[], marks: Mark[], passMark: number): ClassResultRow[] {
  const classes = new Map<string, Student[]>();
  for (const s of students) {
    const k = `${s.grade}|${s.section}|${s.grade >= 11 ? (s.stream ?? "") : ""}`;
    classes.set(k, [...(classes.get(k) ?? []), s]);
  }
  const ids = new Map<string, Mark[]>();
  for (const m of marks) ids.set(m.student_id, [...(ids.get(m.student_id) ?? []), m]);
  return [...classes.values()].flatMap((list) => {
    const first = list[0];
    if (!first) return [];
    const classMarks = list.flatMap((s) => ids.get(s.id) ?? []);
    return computeClassResults(list, subjectsFor(subjects, first.grade, first.grade >= 11 ? first.stream : null), classMarks, first.grade, passMark);
  });
}

export function passRate(scores: (number | null)[], passMark: number): number | null {
  const v = scores.filter((x): x is number => x !== null);
  if (!v.length) return null;
  return Math.round((v.filter((x) => x >= passMark).length / v.length) * 1000) / 10;
}

export function bandCounts(scores: (number | null)[]): Record<GradeBand, number> {
  const out: Record<GradeBand, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const s of scores) if (s !== null) out[gradeBand(s)]++;
  return out;
}

export type GroupStats = { enrolled: number; scored: number; average: number | null; passRate: number | null };

/** Pass rate here is the share of students with results who are promoted under the school's promotion rule. */
export function groupStats(rows: ClassResultRow[]): GroupStats {
  const scores = rows.map((r) => r.annual.average);
  const decided = rows.filter((r) => r.pass !== null);
  return {
    enrolled: rows.length, scored: scores.filter((s) => s !== null).length, average: mean(scores),
    passRate: decided.length ? Math.round((decided.filter((r) => r.pass).length / decided.length) * 1000) / 10 : null,
  };
}

export function genderSplit(rows: ClassResultRow[]) {
  return {
    male: groupStats(rows.filter((r) => r.student.gender === "M")),
    female: groupStats(rows.filter((r) => r.student.gender === "F")),
  };
}

export type SubjectStats = { subject: Subject; count: number; average: number | null; highest: number | null; lowest: number | null; passRate: number | null; bands: Record<GradeBand, number> };

export function subjectScores(rows: ClassResultRow[], subjectId: string): number[] {
  return rows.flatMap((r) => { const v = r.cells[subjectId]?.annual; return v === null || v === undefined ? [] : [v]; });
}

export function subjectStats(rows: ClassResultRow[], subject: Subject, passMark: number): SubjectStats {
  const scores = subjectScores(rows, subject.id);
  return {
    subject, count: scores.length, average: mean(scores),
    highest: scores.length ? Math.max(...scores) : null, lowest: scores.length ? Math.min(...scores) : null,
    passRate: passRate(scores, passMark), bands: bandCounts(scores),
  };
}

/** Subjects with results, best average first. */
export function subjectRanking(rows: ClassResultRow[], subjects: Subject[], passMark: number): SubjectStats[] {
  return subjects.map((s) => subjectStats(rows, s, passMark)).filter((s) => s.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
}

export function topPerformers(rows: ClassResultRow[], count: number): ClassResultRow[] {
  return rows.filter((r) => r.annual.average !== null)
    .sort((a, b) => (b.annual.average ?? 0) - (a.annual.average ?? 0) || a.student.full_name.localeCompare(b.student.full_name))
    .slice(0, count);
}

/** Students the promotion rule does not promote, weakest first. */
export function atRisk(rows: ClassResultRow[]): ClassResultRow[] {
  return rows.filter((r) => r.pass === false)
    .sort((a, b) => (a.annual.average ?? 0) - (b.annual.average ?? 0));
}

export { GRADE_BANDS };
export type { GradeBand };
