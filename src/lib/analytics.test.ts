import { describe, expect, it } from "vitest";
import { atRisk, averageCumulativeGpa, bandCounts, genderSplit, groupStats, passRate, schoolResults, subjectRanking, topPerformers } from "./analytics";
import type { Mark, Student, Subject } from "./school";

const subject = (code: string): Subject => ({ id: code, code, name: code, grades: [9, 10, 11, 12], streams: [], sort_order: 0, created_at: "" });
const subjects = [subject("ENG"), subject("MATH")];
const student = (id: string, gender: string, section = "A"): Student => ({
  id, student_code: id, full_name: id, gender, date_of_birth: null, admission_number: null, admission_date: null, photo_path: null,
  grade: 9, section, stream: null, academic_year: "2019 E.C.", status: "active", verification_token: id, created_at: "", updated_at: "",
});
const mark = (student_id: string, subject_id: string, score: number, semester = 1): Mark => ({ id: `${student_id}${subject_id}${semester}`, student_id, subject_id, grade: 9, semester, academic_year: "2019 E.C.", score, updated_at: "" });
const students = [student("a", "M"), student("b", "F"), student("c", "F"), student("d", "M", "B")];
const marks = [mark("a", "ENG", 90), mark("a", "MATH", 80), mark("b", "ENG", 40), mark("b", "MATH", 50), mark("c", "ENG", 70), mark("c", "MATH", 70), mark("d", "ENG", 60), mark("d", "MATH", 62)];
const rows = schoolResults(students, subjects, marks, 50);

describe("analytics", () => {
  it("passes students whose average reaches 50", () => {
    expect(passRate([50, 49.99, 80, null], 50)).toBe(66.7);
    expect(groupStats(rows, 50)).toMatchObject({ enrolled: 4, scored: 4, passRate: 75 });
  });
  it("ranks each class separately", () => {
    expect(rows.find((r) => r.student.id === "a")?.rank.annual).toBe(1);
    expect(rows.find((r) => r.student.id === "d")?.rank.annual).toBe(1);
  });
  it("groups students into A, B, C, D and F bands", () => {
    expect(bandCounts([95, 85, 80, 72, 55, 45, 42, 10, null])).toEqual({ A: 3, B: 1, C: 2, D: 1, F: 1 });
  });
  it("lists at-risk students below the pass mark, weakest first", () => {
    expect(atRisk(rows, 50).map((r) => r.student.id)).toEqual(["b"]);
  });
  it("orders top performers by average", () => {
    expect(topPerformers(rows, 2).map((r) => r.student.id)).toEqual(["a", "c"]);
  });
  it("splits performance by gender", () => {
    const split = genderSplit(rows, 50);
    expect(split.male.average).toBe(73);
    expect(split.female.passRate).toBe(50);
  });
  it("finds the highest and lowest scoring subjects", () => {
    const ranking = subjectRanking(rows, subjects, 50);
    expect(ranking.map((s) => s.subject.code)).toEqual(["MATH", "ENG"]);
    expect(ranking[1]).toMatchObject({ highest: 90, lowest: 40, average: 65 });
  });
  it("averages each student's 4.0 GPA", () => {
    expect(averageCumulativeGpa([students[0]!, students[1]!], subjects, marks)).toBe(2.69);
  });
});
