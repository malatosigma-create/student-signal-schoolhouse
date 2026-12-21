import { expect, it } from "vitest";
import { filterInbox, selectedPublishable } from "./results-inbox";
const rows = [
  { id: "9a1", grade: 9, section: "A", semester: 1, status: "submitted" },
  { id: "9b2", grade: 9, section: "B", semester: 2, status: "approved" },
  { id: "11a2", grade: 11, section: "A", semester: 2, status: "submitted" },
];
it("filters results by selected grade, section, semester and status", () => {
  expect(filterInbox(rows, { grade: "11", section: "A", semester: "2", status: "submitted" }).map((r) => r.id)).toEqual(["11a2"]);
});
it("publishes only selected visible submissions waiting for approval", () => {
  const visible = filterInbox(rows, { grade: "9", section: "all", semester: "all", status: "all" });
  expect(selectedPublishable(visible, ["9a1", "9b2", "11a2"]).map((r) => r.id)).toEqual(["9a1"]);
});