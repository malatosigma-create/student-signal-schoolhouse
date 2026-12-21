/** Grade 12 historical records: Grades 9–12 marks entered by the office for transcripts. */
import { GRADES, subjectsFor, type Mark, type Student, type Subject } from "./school";

export type HistoryMark = Pick<Mark, "student_id" | "subject_id" | "grade" | "semester" | "score" | "academic_year">;

/** Year a student sat an earlier grade, e.g. Grade 12 in 2019 E.C. → Grade 9 in 2016 E.C. */
export function historicalAcademicYear(currentYear: string, currentGrade: number, grade: number): string {
  const match = /\d{4}/.exec(currentYear);
  if (!match) return currentYear;
  return currentYear.replace(match[0], String(Number(match[0]) - (currentGrade - grade)));
}

export type HistoryColumn = { grade: number; semester: 1 | 2; subject: Subject; header: string };

export function historyHeader(grade: number, semester: number, code: string): string {
  return `G${grade} S${semester} ${code}`;
}

/** Template columns grouped by grade, then semester, then subject. */
export function historyColumns(subjects: Subject[], stream: string | null): HistoryColumn[] {
  return GRADES.flatMap((grade) =>
    ([1, 2] as const).flatMap((semester) =>
      subjectsFor(subjects, grade, grade >= 11 ? stream : null).map((subject) => ({
        grade, semester, subject, header: historyHeader(grade, semester, subject.code),
      })),
    ),
  );
}

export function parseHistoryHeader(value: unknown): { grade: number; semester: 1 | 2; code: string } | null {
  const m = /^G(?:rade)?\s*(9|10|11|12)[\s\-_/]*S(?:em(?:ester)?)?\s*([12])[\s\-_/]*([A-Za-z0-9]+)$/i.exec(String(value ?? "").trim());
  if (!m) return null;
  return { grade: Number(m[1]), semester: m[2] === "1" ? 1 : 2, code: (m[3] ?? "").toUpperCase() };
}

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export type HistoryImport = { marks: HistoryMark[]; errors: string[]; students: number };

/** Reads one sheet of the Grade 12 import template. Only valid rows are returned; every problem is listed. */
export function parseHistorySheet(
  rows: unknown[][],
  ctx: { students: Student[]; subjects: Subject[]; currentYear: string; sheet?: string },
): HistoryImport {
  const where = ctx.sheet ? `${ctx.sheet}: ` : "";
  const errors: string[] = [];
  const headerIndex = rows.findIndex((r) => r.some((c) => norm(c) === "studentid"));
  const header = rows[headerIndex];
  if (!header) return { marks: [], errors: [`${where}no "Student ID" column found`], students: 0 };
  const idCol = header.findIndex((c) => norm(c) === "studentid");
  const byCode = new Map(ctx.subjects.map((s) => [s.code.toUpperCase(), s]));
  const columns: { index: number; grade: number; semester: 1 | 2; subject: Subject }[] = [];
  header.forEach((cell, index) => {
    const parsed = parseHistoryHeader(cell);
    if (!parsed) return;
    const subject = byCode.get(parsed.code);
    if (!subject) return void errors.push(`${where}unknown subject code "${parsed.code}" in column "${String(cell)}"`);
    columns.push({ index, grade: parsed.grade, semester: parsed.semester, subject });
  });
  if (!columns.length) errors.push(`${where}no mark columns found (expected headers like "G9 S1 ENG")`);
  const grade12 = new Map(ctx.students.filter((s) => s.grade === 12).map((s) => [s.student_code.trim().toUpperCase(), s]));
  const marks: HistoryMark[] = [];
  const seen = new Set<string>();
  rows.slice(headerIndex + 1).forEach((row, i) => {
    const line = headerIndex + 2 + i;
    const code = String(row[idCol] ?? "").trim();
    if (!code) return;
    const student = grade12.get(code.toUpperCase());
    if (!student) return void errors.push(`${where}row ${line}: "${code}" is not a Grade 12 Student ID`);
    seen.add(student.id);
    for (const col of columns) {
      const raw = row[col.index];
      if (raw === null || raw === undefined || String(raw).trim() === "") continue;
      const score = Number(raw);
      if (Number.isNaN(score) || score < 0 || score > 100) {
        errors.push(`${where}row ${line}: ${historyHeader(col.grade, col.semester, col.subject.code)} "${String(raw)}" is not a mark from 0 to 100`);
        continue;
      }
      marks.push({
        student_id: student.id, subject_id: col.subject.id, grade: col.grade, semester: col.semester,
        score: Math.round(score * 100) / 100,
        academic_year: historicalAcademicYear(student.academic_year || ctx.currentYear, 12, col.grade),
      });
    }
  });
  return { marks, errors, students: seen.size };
}

const key = (m: Pick<Mark, "student_id" | "subject_id" | "grade" | "semester">) => `${m.student_id}:${m.subject_id}:${m.grade}:${m.semester}`;

/** Saved marks keep the academic year they were first recorded under. */
export function keepExistingYears(marks: HistoryMark[], existing: Pick<Mark, "student_id" | "subject_id" | "grade" | "semester" | "academic_year">[]): HistoryMark[] {
  const years = new Map(existing.map((m) => [key(m), m.academic_year]));
  return marks.map((m) => ({ ...m, academic_year: years.get(key(m)) ?? m.academic_year }));
}
