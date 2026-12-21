import { describe, expect, it } from "vitest";
import { historicalAcademicYear, historyColumns, keepExistingYears, parseHistoryHeader, parseHistorySheet } from "./history";
import { DEFAULT_SUBJECTS, type Student, type Subject } from "./school";

const subjects: Subject[] = DEFAULT_SUBJECTS.map((s, i) => ({ id: `sub-${s.code}`, code: s.code, name: s.name, grades: s.grades, streams: s.streams, sort_order: i, created_at: "" }));
const student = (id: string, code: string, grade = 12): Student => ({
  id, student_code: code, full_name: `Student ${code}`, gender: "M", date_of_birth: null, admission_number: null, admission_date: null, photo_path: null,
  grade, section: "A", stream: grade >= 11 ? "natural" : null, academic_year: "2019 E.C.", status: "active", verification_token: id, created_at: "", updated_at: "",
});
const students = [student("s1", "BH19-0200"), student("s2", "BH19-0201"), student("s9", "BH19-0001", 9)];
const ctx = { students, subjects, currentYear: "2019 E.C." };

describe("Grade 12 historical marks", () => {
  it("dates each earlier grade one year back from Grade 12", () => {
    expect([9, 10, 11, 12].map((g) => historicalAcademicYear("2019 E.C.", 12, g))).toEqual(["2016 E.C.", "2017 E.C.", "2018 E.C.", "2019 E.C."]);
  });
  it("groups template columns by grade then semester", () => {
    const cols = historyColumns(subjects, "natural");
    expect(cols[0]?.header).toBe("G9 S1 ENG");
    expect(cols.map((c) => `${c.grade}-${c.semester}`).filter((v, i, a) => a.indexOf(v) === i)).toEqual(["9-1", "9-2", "10-1", "10-2", "11-1", "11-2", "12-1", "12-2"]);
  });
  it("puts Agriculture and Web Design, not Civics or HPE, in the Grade 11–12 columns", () => {
    const g12 = historyColumns(subjects, "social").filter((c) => c.grade === 12 && c.semester === 1).map((c) => c.subject.code);
    expect(g12).toEqual(expect.arrayContaining(["AGR", "WEB"]));
    expect(g12).not.toContain("CIV");
    expect(g12).not.toContain("HPE");
  });
  it("reads template column headers", () => {
    expect(parseHistoryHeader("G10 S2 math")).toEqual({ grade: 10, semester: 2, code: "MATH" });
    expect(parseHistoryHeader("Full Name")).toBeNull();
  });
  it("imports valid marks with their historical academic year", () => {
    const out = parseHistorySheet([["Student ID", "Full Name", "G9 S1 ENG", "G12 S2 AGR"], ["bh19-0200", "x", 78.5, 91]], ctx);
    expect(out.errors).toEqual([]);
    expect(out.marks).toEqual([
      { student_id: "s1", subject_id: "sub-ENG", grade: 9, semester: 1, score: 78.5, academic_year: "2016 E.C." },
      { student_id: "s1", subject_id: "sub-AGR", grade: 12, semester: 2, score: 91, academic_year: "2019 E.C." },
    ]);
  });
  it("rejects Student IDs that are not Grade 12 students", () => {
    const out = parseHistorySheet([["Student ID", "G9 S1 ENG"], ["BH19-0001", 70], ["NOPE", 70]], ctx);
    expect(out.marks).toEqual([]);
    expect(out.errors).toHaveLength(2);
  });
  it("rejects marks outside 0–100 and leaves blanks alone", () => {
    const out = parseHistorySheet([["Student ID", "G9 S1 ENG", "G9 S2 ENG", "G10 S1 ENG"], ["BH19-0201", 101, "", "abc"]], ctx);
    expect(out.marks).toEqual([]);
    expect(out.errors).toHaveLength(2);
  });
  it("reports unknown subject codes", () => {
    expect(parseHistorySheet([["Student ID", "G9 S1 XYZ"], ["BH19-0200", 60]], ctx).errors[0]).toMatch(/XYZ/);
  });
  it("keeps the academic year of marks already on record", () => {
    const mark = { student_id: "s1", subject_id: "sub-ENG", grade: 11, semester: 1, score: 80, academic_year: "2018 E.C." };
    expect(keepExistingYears([mark], [{ ...mark, academic_year: "2017 E.C." }])[0]?.academic_year).toBe("2017 E.C.");
  });
});
