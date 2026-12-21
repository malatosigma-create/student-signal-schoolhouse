import { expect, it } from "vitest";
import { DEFAULT_SUBJECTS, subjectAllowedInGrade, subjectsFor, type Subject } from "./school";

const subjects: Subject[] = DEFAULT_SUBJECTS.map((s, i) => ({ id: s.code, code: s.code, name: s.name, grades: s.grades, streams: s.streams, sort_order: i, created_at: "" }));
const codes = (grade: number, stream: string | null) => subjectsFor(subjects, grade, stream).map((s) => s.code);

it("excludes HPE from Grades 11 and 12 but retains Grades 9 and 10", () => {
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("HPE", g))).toEqual([true, true, false, false]);
});
it("excludes CIV from Grades 11 and 12 but retains Grades 9 and 10", () => {
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("CIV", g))).toEqual([true, true, false, false]);
});
it("teaches Agriculture and Web Design only in Grades 11 and 12", () => {
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("AGR", g))).toEqual([false, false, true, true]);
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("WEB", g))).toEqual([false, false, true, true]);
});
it("Grades 9–10 continue with Civics and HPE and have no Agriculture or Web Design", () => {
  for (const g of [9, 10]) {
    expect(codes(g, null)).toEqual(expect.arrayContaining(["CIV", "HPE"]));
    expect(codes(g, null)).not.toEqual(expect.arrayContaining(["AGR"]));
    expect(codes(g, null)).not.toEqual(expect.arrayContaining(["WEB"]));
  }
});
it("Grades 11–12 replace Civics and HPE with Agriculture and Web Design in both streams", () => {
  for (const g of [11, 12]) for (const stream of ["natural", "social"]) {
    const list = codes(g, stream);
    expect(list).toEqual(expect.arrayContaining(["AGR", "WEB"]));
    expect(list).not.toContain("CIV");
    expect(list).not.toContain("HPE");
  }
});
it("Agriculture and Web Design default to a pass mark of 50", () => {
  expect(DEFAULT_SUBJECTS.filter((s) => ["AGR", "WEB"].includes(s.code)).map((s) => s.passMark)).toEqual([50, 50]);
});
