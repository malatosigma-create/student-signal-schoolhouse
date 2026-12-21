export type InboxFilters = { grade: string; section: string; semester: string; status: string };
export function filterInbox<T extends { grade: number; section: string; semester: number; status: string }>(rows: T[], filters: InboxFilters): T[] {
  return rows.filter((r) => (filters.grade === "all" || r.grade === Number(filters.grade)) && (filters.section === "all" || r.section === filters.section) && (filters.semester === "all" || r.semester === Number(filters.semester)) && (filters.status === "all" || r.status === filters.status));
}
export function selectedPublishable<T extends { id: string; status: string }>(visible: T[], selected: string[]): T[] {
  return visible.filter((r) => r.status === "submitted" && selected.includes(r.id));
}