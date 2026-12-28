import { describe, expect, it } from "vitest";
import { publishedMarks } from "./results";
import type { Mark } from "./school";

const mark = (grade: number, semester: number): Mark => ({
  id: `${grade}-${semester}`, student_id: "s", subject_id: "x", grade, semester, academic_year: "", score: 70, updated_at: "",
});

describe("students only see approved results", () => {
  const marks = [mark(10, 1), mark(10, 2), mark(9, 1), mark(9, 2)];
  it("hides the current grade's semesters the admin has not approved", () => {
    expect(publishedMarks(marks, 10, { sem1: true, sem2: false }).map((m) => m.id)).toEqual(["10-1", "9-1", "9-2"]);
  });
  it("shows nothing from the current grade when no semester is approved", () => {
    expect(publishedMarks(marks, 10, { sem1: false, sem2: false }).map((m) => m.id)).toEqual(["9-1", "9-2"]);
  });
});

describe("marks on a student's own transcript", () => {
  const m = (grade: number, semester: number, academic_year: string): Mark => ({ ...mark(grade, semester), id: `${grade}-${semester}-${academic_year}`, academic_year });
  const marks = [m(9, 1, "2016 E.C."), m(11, 2, "2018 E.C."), m(12, 1, "2019 E.C."), m(12, 2, "2019 E.C."), m(11, 1, "2019 E.C.")];
  it("includes earlier grades from earlier years and only approved current-year semesters", async () => {
    const { studentVisibleMarks } = await import("./results");
    const approved = new Set(["12|1|2019 E.C."]);
    expect(studentVisibleMarks(marks, 12, "2019 E.C.", approved).map((x) => x.id)).toEqual(["9-1-2016 E.C.", "11-2-2018 E.C.", "12-1-2019 E.C."]);
  });
});

describe("class results and transcripts", () => {
  const subject = (id: string, code: string) => ({ id, code, name: code, grades: [9, 10, 11, 12], streams: [], sort_order: 0, created_at: "" });
  const student = (id: string, grade: number, stream: string | null = null) => ({
    id, student_code: id, full_name: id, gender: "M", date_of_birth: null, admission_number: null, admission_date: null, photo_path: null,
    grade, section: "A", stream, academic_year: "2019 E.C.", status: "active", verification_token: id, created_at: "", updated_at: "",
  });
  const score = (studentId: string, subjectId: string, grade: number, value: number): Mark => ({
    id: `${studentId}-${subjectId}-${grade}`, student_id: studentId, subject_id: subjectId, grade, semester: 1, academic_year: "", score: value, updated_at: "",
  });

  it("does not promote a Grade 11 natural science student with Physics below 35, whatever the average", async () => {
    const { computeClassResults } = await import("./results");
    const subjects = [subject("m", "MATH"), subject("e", "ENG"), subject("p", "PHY"), subject("a", "AMH")];
    const marks = [score("s", "m", 11, 95), score("s", "e", 11, 95), score("s", "p", 11, 34), score("s", "a", 11, 95)];
    expect(computeClassResults([student("s", 11, "natural")], subjects, marks, 11, 50)[0]?.pass).toBe(false);
    // The same marks in Grade 10 pass: one subject below 50 and an average of 79.75.
    const g10 = marks.map((m) => ({ ...m, grade: 10 }));
    expect(computeClassResults([student("s", 10)], subjects, g10, 10, 50)[0]?.pass).toBe(true);
  });

  it("ranks a student within the class for each grade on the transcript", async () => {
    const { computeTranscript, rankTranscript } = await import("./results");
    const subjects = [subject("m", "MATH")];
    const a = student("a", 10), b = student("b", 10), c = student("c", 10);
    const marks = [score("a", "m", 9, 60), score("b", "m", 9, 80), score("c", "m", 9, 70), score("a", "m", 10, 90), score("b", "m", 10, 50)];
    const ranked = rankTranscript(computeTranscript(a, subjects, marks.filter((m) => m.student_id === "a")), a, [a, b, c], subjects, marks);
    expect(ranked.years.map((y) => y.rank)).toEqual([{ rank: 3, of: 3 }, { rank: 1, of: 2 }, null, null]);
  });
});
