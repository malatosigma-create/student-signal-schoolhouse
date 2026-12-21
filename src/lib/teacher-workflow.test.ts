import { describe, expect, it } from "vitest";
import { assignedSubjectIds } from "./teacher-workflow";
describe("subject teacher assignments", () => {
  it("limits subjects to the teacher's selected grade and section", () => {
    const classes = [
      { grade: 9, section: "A", teacher_subjects: [{ subject_id: "math" }] },
      { grade: 9, section: "B", teacher_subjects: [{ subject_id: "physics" }] },
      { grade: 10, section: "A", teacher_subjects: [{ subject_id: "chemistry" }] },
    ];
    expect([...assignedSubjectIds(classes, 9, "A")]).toEqual(["math"]);
    expect([...assignedSubjectIds(classes, 12, "C")]).toEqual([]);
  });
});
