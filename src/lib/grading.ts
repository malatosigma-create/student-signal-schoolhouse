/** Pure grading rules shared by mark sheets, rosters and transcripts. */

export type LetterGrade = {
  letter: string;
  points: number;
};

/** Ethiopian secondary 4.0 scale. */
const SCALE: { min: number; letter: string; points: number }[] = [
  { min: 90, letter: "A+", points: 4.0 },
  { min: 85, letter: "A", points: 4.0 },
  { min: 80, letter: "A-", points: 3.75 },
  { min: 75, letter: "B+", points: 3.5 },
  { min: 70, letter: "B", points: 3.0 },
  { min: 65, letter: "B-", points: 2.75 },
  { min: 60, letter: "C+", points: 2.5 },
  { min: 50, letter: "C", points: 2.0 },
  { min: 45, letter: "C-", points: 1.75 },
  { min: 40, letter: "D", points: 1.0 },
  { min: 0, letter: "F", points: 0 },
];

export const GRADE_SCALE = SCALE;

export function letterGrade(score: number): LetterGrade {
  const row = SCALE.find((r) => score >= r.min) ?? SCALE[SCALE.length - 1]!;
  return { letter: row.letter, points: row.points };
}

export type GradeBand = "A" | "B" | "C" | "D" | "F";
export const GRADE_BANDS: GradeBand[] = ["A", "B", "C", "D", "F"];

/** Letter family of a score: A+/A/A- are band A, and so on. */
export function gradeBand(score: number): GradeBand {
  const first = letterGrade(score).letter.charAt(0);
  return first === "A" || first === "B" || first === "C" || first === "D" ? first : "F";
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function mean(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && !Number.isNaN(x));
  if (v.length === 0) return null;
  return round2(v.reduce((a, b) => a + b, 0) / v.length);
}

export function sum(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && !Number.isNaN(x));
  if (v.length === 0) return null;
  return round2(v.reduce((a, b) => a + b, 0));
}

export function isPass(average: number | null, passMark: number): boolean | null {
  if (average === null) return null;
  return average >= passMark;
}

/**
 * Competition ranking: equal averages share a rank and the next rank is skipped
 * (e.g. 1, 2, 2, 4). Entries without an average are unranked (null).
 */
export function rankBy<T>(items: T[], score: (item: T) => number | null): Map<T, number | null> {
  const result = new Map<T, number | null>();
  const scored = items
    .map((item) => ({ item, s: score(item) }))
    .filter((x): x is { item: T; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s);
  let lastScore: number | null = null;
  let lastRank = 0;
  scored.forEach((x, i) => {
    if (lastScore === null || x.s !== lastScore) {
      lastRank = i + 1;
      lastScore = x.s;
    }
    result.set(x.item, lastRank);
  });
  for (const item of items) if (!result.has(item)) result.set(item, null);
  return result;
}

export type SubjectScores = { sem1: number | null; sem2: number | null };

/** Annual subject result: mean of the semesters that have a score. */
export function annualSubjectScore(s: SubjectScores): number | null {
  return mean([s.sem1, s.sem2]);
}

/** Semester summary for one student: total, average across subjects with a score. */
export function semesterSummary(scores: (number | null)[]) {
  return { total: sum(scores), average: mean(scores), count: scores.filter((x) => x !== null).length };
}

/** Annual average = mean of the two semester averages. */
export function annualAverage(sem1Avg: number | null, sem2Avg: number | null): number | null {
  return mean([sem1Avg, sem2Avg]);
}

/** Cumulative 4-year average = mean of the annual averages that exist. */
export function cumulativeAverage(annualAverages: (number | null)[]): number | null {
  return mean(annualAverages);
}

/** Lowest mark allowed in a Grade 11 core subject, whatever the average. */
export const CORE_SUBJECT_FLOOR = 35;
/** Points above the pass mark the average must reach with 0, 1, 2 or 3 failed subjects (50, 52, 53, 54). */
const FAILED_SUBJECT_STEPS = [0, 2, 3, 4];

/** Average needed for promotion with this many subjects below the pass mark; null when no average is enough (4 or more). */
export function requiredAverage(failedSubjects: number, passMark: number): number | null {
  const step = FAILED_SUBJECT_STEPS[failedSubjects];
  return step === undefined ? null : passMark + step;
}

/**
 * Oromia Education Bureau promotion rule: each subject below the pass mark raises the average a student needs,
 * four or more failed subjects are never promoted, and no core subject may fall below 35.
 */
export function promotionDecision(input: {
  scores: (number | null)[];
  average: number | null;
  passMark: number;
  coreScores?: (number | null)[];
}): boolean | null {
  if (input.average === null) return null;
  const failed = input.scores.filter((s) => s !== null && s < input.passMark).length;
  const needed = requiredAverage(failed, input.passMark);
  if (needed === null || input.average < needed) return false;
  return !(input.coreScores ?? []).some((s) => s !== null && s < CORE_SUBJECT_FLOOR);
}

/** The promotion rule in one sentence, for the foot of rosters. */
export function promotionRuleNote(passMark: number, grade?: number): string {
  const needs = [1, 2, 3].map((k) => requiredAverage(k, passMark)).join(", ");
  return `Promotion: every subject ${passMark} or above; with 1, 2 or 3 subjects below ${passMark} the average must reach ${needs}; 4 or more subjects below ${passMark} is not promoted.${grade === 11 ? ` Grade 11 core subjects may not fall below ${CORE_SUBJECT_FLOOR}.` : ""}`;
}
