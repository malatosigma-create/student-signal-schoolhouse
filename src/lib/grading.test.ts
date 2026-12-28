import { describe, expect, it } from "vitest";
import {
  annualAverage,
  cumulativeAverage,
  isPass,
  letterGrade,
  rankBy,
  semesterSummary,
  annualSubjectScore,
  promotionDecision,
  requiredAverage,
} from "./grading";

describe("grading rules", () => {
  it("passes a student whose average is exactly the 50 pass mark", () => {
    expect(isPass(50, 50)).toBe(true);
    expect(isPass(49.99, 50)).toBe(false);
  });

  it("maps scores onto the 4.0 letter scale", () => {
    expect(letterGrade(92)).toEqual({ letter: "A+", points: 4 });
    expect(letterGrade(80)).toEqual({ letter: "A-", points: 3.75 });
    expect(letterGrade(50)).toEqual({ letter: "C", points: 2 });
    expect(letterGrade(39)).toEqual({ letter: "F", points: 0 });
  });

  it("totals and averages only the subjects that have a score", () => {
    expect(semesterSummary([80, 70, null])).toEqual({ total: 150, average: 75, count: 2 });
  });

  it("annual subject score is the mean of both semesters", () => {
    expect(annualSubjectScore({ sem1: 70, sem2: 81 })).toBe(75.5);
    expect(annualSubjectScore({ sem1: 70, sem2: null })).toBe(70);
  });

  it("annual and cumulative averages average their parts", () => {
    expect(annualAverage(70, 80)).toBe(75);
    expect(cumulativeAverage([70, 80, 90, 60])).toBe(75);
  });

  it("tied students share a rank and the next rank is skipped", () => {
    const a = { s: 90 }, b = { s: 85 }, c = { s: 85 }, d = { s: 70 }, e = { s: null };
    const ranks = rankBy([a, b, c, d, e], (x) => x.s);
    expect([ranks.get(a), ranks.get(b), ranks.get(c), ranks.get(d), ranks.get(e)]).toEqual([
      1, 2, 2, 4, null,
    ]);
  });
});

describe("promotion rule (Oromia Education Bureau, Grades 9–11)", () => {
  const decide = (scores: number[], coreScores?: number[]) =>
    promotionDecision({ scores, average: scores.reduce((a, b) => a + b, 0) / scores.length, passMark: 50, ...(coreScores ? { coreScores } : {}) });

  it("raises the average needed with each failed subject: 52, 53, 54, then never", () => {
    expect([0, 1, 2, 3, 4].map((k) => requiredAverage(k, 50))).toEqual([50, 52, 53, 54, null]);
  });
  it("promotes a student with every subject at 50 or above", () => {
    expect(decide([50, 50, 50, 50])).toBe(true);
  });
  it("needs 52 with one subject below 50", () => {
    expect(decide([49, 55, 52, 52])).toBe(true); // average 52
    expect(decide([49, 54, 52, 52])).toBe(false); // average 51.75
  });
  it("needs 53 with two subjects below 50", () => {
    expect(decide([45, 45, 61, 61])).toBe(true); // average 53
    expect(decide([45, 45, 60, 61])).toBe(false); // average 52.75
  });
  it("needs 54 with three subjects below 50", () => {
    expect(decide([40, 40, 40, 96])).toBe(true); // average 54
    expect(decide([40, 40, 40, 95])).toBe(false); // average 53.75
  });
  it("never promotes with four or more subjects below 50", () => {
    expect(decide([49, 49, 49, 49, 100, 100, 100, 100])).toBe(false);
  });
  it("blocks Grade 11 promotion when a core subject is below 35", () => {
    expect(decide([34, 80, 80, 80], [34, 80])).toBe(false);
    expect(decide([35, 80, 80, 80], [35, 80])).toBe(true);
  });
  it("gives no decision without an average", () => {
    expect(promotionDecision({ scores: [null], average: null, passMark: 50 })).toBeNull();
  });
});
