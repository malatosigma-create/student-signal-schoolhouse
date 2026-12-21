export function detectedSections(students: { grade: number; section: string; status: string }[], grade: number | null, status: string | null) {
  return [...new Set(students.filter((s) => (grade === null || s.grade === grade) && (status === null || s.status === status)).map((s) => s.section))].sort();
}
