import { describe, expect, it } from "vitest";
import { detectedSections } from "./student-filters";
describe("detected student sections", () => {
  it("shows only sections belonging to the selected grade, not static A–H", () => {
    const students = [
      { grade: 12, section: "A", status: "active" },
      { grade: 12, section: "B", status: "active" },
      { grade: 12, section: "C", status: "active" },
      { grade: 9, section: "H", status: "active" },
    ];
    expect(detectedSections(students, 12, "active")).toEqual(["A", "B", "C"]);
    expect(detectedSections(students, 9, "active")).toEqual(["H"]);
  });
});
