import { expect, it } from "vitest";
import { matchMarkStudent } from "./marks-import";
const students = [{ student_code: "STU1", full_name: "Abdi Dejene Daba" }, { student_code: "STU2", full_name: "Other Student" }];
it("matches a unique full name, ignoring case and repeated spaces", () => {
 expect(matchMarkStudent(students, "", " abdi  dejene DABA ")?.student_code).toBe("STU1");
});
it("does not guess duplicated or similar names, and never ignores a wrong ID", () => {
 expect(matchMarkStudent([...students, { ...students[0]!, student_code: "STU3" }], "", "Abdi Dejene Daba")).toBeUndefined();
 expect(matchMarkStudent(students, "", "Abdi Dejane Daba")).toBeUndefined();
 expect(matchMarkStudent(students, "BAD", "Abdi Dejene Daba")).toBeUndefined();
});
