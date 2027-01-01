/** A supplied ID is authoritative. Without an ID, only a unique full-name match is accepted. */
export function matchMarkStudent<T extends { student_code: string; full_name: string }>(students: T[], code: string, name: string): T | undefined {
  const normalize = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");
  if (code.trim()) return students.find((s) => normalize(s.student_code) === normalize(code));
  const found = students.filter((s) => normalize(s.full_name) === normalize(name));
  return found.length === 1 ? found[0] : undefined;
}
