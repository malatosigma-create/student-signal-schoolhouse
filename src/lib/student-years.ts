import type { Student } from "./school";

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
