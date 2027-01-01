import { describe, expect, it } from "vitest";
import { availableYears, studentsInYear } from "./student-years";
import type { Student } from "./school";
const student: Student = { id: "s", student_code: "STU1", full_name: "Student", gender: "M", grade: 10, section: "B", stream: null, academic_year: "2020 E.C.", status: "active", date_of_birth: null, admission_date: null, admission_number: null, photo_path: null, verification_token: "v", created_at: "", updated_at: "" };
describe("year history", () => {
 it("offers one year initially and two after promotion", () => {
  expect(availableYears([{ ...student, academic_year: "2019 E.C." }], [], "2019 E.C.")).toEqual(["2019 E.C."]);
  expect(availableYears([student], [{ academic_year: "2019 E.C." }], "2020 E.C.")).toEqual(["2020 E.C.", "2019 E.C."]);
 });
 it("shows the saved earlier grade and section, without changing the current student", () => {
  const old = studentsInYear([student], [{ student_id: "s", grade: 9, section: "A", academic_year: "2019 E.C.", stream: null, status: "active" }], "2019 E.C.");
  expect(old[0]).toMatchObject({ grade: 9, section: "A", academic_year: "2019 E.C." });
  expect(student.grade).toBe(10);
  expect(studentsInYear([student], [], "2020 E.C.")[0]?.grade).toBe(10);
 });
});
