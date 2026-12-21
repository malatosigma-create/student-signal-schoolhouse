import { expect, it } from "vitest";
import { subjectAllowedInGrade } from "./school";
it("excludes HPE from Grades 11 and 12 but retains Grades 9 and 10", () => {
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("HPE", g))).toEqual([true, true, false, false]);
});
it("excludes CIV from Grades 11 and 12 but retains Grades 9 and 10", () => {
  expect([9, 10, 11, 12].map((g) => subjectAllowedInGrade("CIV", g))).toEqual([true, true, false, false]);
});