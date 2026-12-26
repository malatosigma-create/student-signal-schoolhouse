/** Document eligibility is separate from enrollment and result-entry eligibility. */
export const ROSTER_GRADES = [9, 10, 11] as const;
export function hasRoster(grade: number): boolean {
  return ROSTER_GRADES.some((g) => g === grade);
}
export type TranscriptFormat = "standard" | "scholarship" | "combined";
export function transcriptSchoolName(name: string, scholarship: boolean): string {
  return scholarship ? name.replace(/\bspecial\b/gi, "").replace(/\s+/g, " ").trim() : name;
}

/** Intl supplies Ethiopian leap-year rules and the school's local date. */
export function ethiopianAcademicYear(date = new Date()): string {
  const year = new Intl.DateTimeFormat("en-u-ca-ethiopic", { year: "numeric", timeZone: "Africa/Addis_Ababa" })
    .formatToParts(date).find((part) => part.type === "year")?.value;
  if (!year) throw new Error("Could not determine the Ethiopian year");
  return `${year} E.C.`;
}
export type TableLayout = "consolidated" | "by-grade";
export type ScholarshipLayout = TableLayout;
/** Each format picks one table or four grade tables; standard defaults to the official 2×2, scholarship to one table. */
export function consolidatedTranscript(scholarship: boolean, scholarshipLayout: TableLayout = "consolidated", standardLayout: TableLayout = "by-grade") {
  return (scholarship ? scholarshipLayout : standardLayout) === "consolidated";
}

/** How the logo prints on papers: the round badge with its background, or the mark alone. */
export type LogoStyle = "badge" | "plain";
export function logoStyle(value: string | null | undefined): LogoStyle {
  return value === "plain" ? "plain" : "badge";
}

/** What a Grade 12 student sees: nothing, the Semester I report card, then the 4-year transcript once Semester II is published. */
export type Grade12Stage = "pending" | "semester1" | "transcript";
export function grade12PortalStage(published: { sem1: boolean; sem2: boolean }): Grade12Stage {
  return published.sem2 ? "transcript" : published.sem1 ? "semester1" : "pending";
}

export const LOCAL_HEADLINE = "MANA BARUMSA ADDAA BURQA HARBUU SADARKAA LAMMAFFAA";

/** Age in whole years on a date, from an ISO date of birth. */
export function ageOn(dateOfBirth: string | null | undefined, on = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth ?? "");
  if (!m) return null;
  const month = on.getMonth() + 1;
  const before = month < Number(m[2]) || (month === Number(m[2]) && on.getDate() < Number(m[3]));
  const age = on.getFullYear() - Number(m[1]) - (before ? 1 : 0);
  return age >= 0 && age < 120 ? age : null;
}
