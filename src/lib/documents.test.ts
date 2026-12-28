import { describe, expect, it } from "vitest";
import { consolidatedTranscript, ethiopianAcademicYear, grade12PortalStage, hasRoster, logoStyle, ROSTER_GRADES, transcriptSchoolName } from "./documents";

describe("school document rules", () => {
  it("Grade 12 receives no roster while Grades 9–11 remain eligible", () => {
    expect(ROSTER_GRADES).toEqual([9, 10, 11]);
    expect([9, 10, 11, 12].map(hasRoster)).toEqual([true, true, true, false]);
  });
  it("only the scholarship name omits Special", () => {
    expect(transcriptSchoolName("Burka Harbu Special Secondary School", true)).toBe("Burka Harbu Secondary School");
    expect(transcriptSchoolName("Burka Harbu Special Secondary School", false)).toBe("Burka Harbu Special Secondary School");
  });
  it("detects the school's current Ethiopian year", () => {
    expect(ethiopianAcademicYear(new Date("2026-12-01T02:14:00Z"))).toBe("2019 E.C.");
  });
  it("advances to 2020 on September 12 in the Gregorian pre-leap year", () => {
    expect(ethiopianAcademicYear(new Date("2027-09-11T12:00:00Z"))).toBe("2019 E.C.");
    expect(ethiopianAcademicYear(new Date("2027-09-12T00:00:00Z"))).toBe("2020 E.C.");
  });
  it("rolls over at Ethiopian midnight on an ordinary New Year", () => {
    expect(ethiopianAcademicYear(new Date("2026-09-10T20:59:59Z"))).toBe("2018 E.C.");
    expect(ethiopianAcademicYear(new Date("2026-09-10T21:00:00Z"))).toBe("2019 E.C.");
  });
});

describe("Grade 12 download restrictions", () => {
  const school = { name: "Burka Harbu Special Secondary School", local: "", principal: "", registrar: "" };
  it("rejects a Grade 12 roster PDF", async () => {
    const { rosterPdf } = await import("./pdf");
    await expect(rosterPdf({ rows: [], subjects: [], period: "annual", grade: 12, section: "A", stream: "natural", academicYear: "2019 E.C.", passMark: 50, school })).rejects.toThrow("Grade 12 receives transcripts");
  });
});

describe("transcript layout rules", () => {
  it("standard uses the official four grade tables unless one table is chosen", () => {
    expect(consolidatedTranscript(false)).toBe(false);
    expect(consolidatedTranscript(false, "consolidated")).toBe(false);
    expect(consolidatedTranscript(false, "consolidated", "by-grade")).toBe(false);
    expect(consolidatedTranscript(false, "by-grade", "consolidated")).toBe(true);
  });
  it("papers keep the logo background unless the school chooses the plain mark", () => {
    expect(logoStyle(undefined)).toBe("badge");
    expect(logoStyle("badge")).toBe("badge");
    expect(logoStyle("plain")).toBe("plain");
  });
  it("scholarship allows one table or separate grade tables", () => {
    expect(consolidatedTranscript(true, "consolidated")).toBe(true);
    expect(consolidatedTranscript(true, "by-grade")).toBe(false);
  });
});

describe("Grade 12 student portal stages", () => {
  it("shows nothing before Semester I is published", () => {
    expect(grade12PortalStage({ sem1: false, sem2: false })).toBe("pending");
  });
  it("shows the Semester I report card once Semester I is published", () => {
    expect(grade12PortalStage({ sem1: true, sem2: false })).toBe("semester1");
  });
  it("switches to the 4-year transcript once Semester II is published", () => {
    expect(grade12PortalStage({ sem1: true, sem2: true })).toBe("transcript");
  });
});

describe("age printed on the transcript", () => {
  it("counts whole years and waits for the birthday", async () => {
    const { ageOn } = await import("./documents");
    expect(ageOn("2008-06-18", new Date(2026, 5, 17))).toBe(17);
    expect(ageOn("2008-06-18", new Date(2026, 5, 18))).toBe(18);
    expect(ageOn(null)).toBeNull();
  });
});
