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
export type ScholarshipLayout = "consolidated" | "by-grade";
export function consolidatedTranscript(scholarship: boolean, layout: ScholarshipLayout = "consolidated") {
  return !scholarship || layout === "consolidated";
}
