import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, Eye, Loader2, Send, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useStaff } from "@/hooks/use-staff";
import { settingsQuery, studentsQuery, subjectsQuery, submissionsQuery, useClassMarks } from "@/lib/queries";
import { myTeachingQuery, subjectSubmissionsQuery } from "@/lib/teacher-workflow";
import { computeClassResults, fmt } from "@/lib/results";
import { defaultStream, subjectsFor } from "@/lib/school";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { filterInbox, selectedPublishable, type InboxFilters } from "@/lib/results-inbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/results")({
  head: () => ({ meta: [
    { title: "Results Review — Burka Harbu SSS" },
    { name: "description", content: "Subject marks, homeroom review and final school approval." },
    { property: "og:title", content: "Results Review — Burka Harbu SSS" },
    { property: "og:description", content: "Review subject submissions and publish approved class records." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: ResultsPage,
});

function ResultsPage() {
  const qc = useQueryClient();
  const { data: me } = useStaff();
  const { data: settings } = useQuery(settingsQuery);
  const year = settings?.current_academic_year ?? "";
  const { data: subs = [] } = useQuery(submissionsQuery(year));
  const { data: subjectSubs = [] } = useQuery(subjectSubmissionsQuery(year));
  const { data: students = [] } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { data: mine = [] } = useQuery({ ...myTeachingQuery, enabled: !!me?.teacherOnly });
  const [filters, setFilters] = useState<InboxFilters>({ grade: "all", section: "all", semester: "all", status: "submitted" });
  const [selected, setSelected] = useState<string[]>([]);
  const visible = filterInbox(subs, filters);
  const publishable = selectedPublishable(visible, selected);
  function changeFilter(key: keyof InboxFilters, value: string) {
    setFilters((old) => ({ ...old, [key]: value, ...(key === "grade" ? { section: "all" } : {}) }));
    setSelected([]);
  }
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ grade: number; section: string; semester: number } | null>(null);
  const classes = useMemo(() => {
    if (me?.teacherOnly) return mine;
    const m = new Map<string, { grade: number; section: string }>();
    for (const s of students) if (s.status === "active" && s.academic_year === year) m.set(`${s.grade}${s.section}`, { grade: s.grade, section: s.section });
    return [...m.values()].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  }, [me, mine, students, year]);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, message: string) {
    if (busy || !year || !me) return;
    setBusy(true);
    try {
      const { error } = await action();
      if (error) throw error;
      await Promise.all([qc.invalidateQueries({ queryKey: ["submissions"] }), qc.invalidateQueries({ queryKey: ["subject-submissions"] }), qc.invalidateQueries({ queryKey: ["marks"] })]);
      toast.success(message);
    } catch (e) { toast.error((e as { message?: string }).message ?? "Could not update results"); }
    finally { setBusy(false); }
  }

  return <div>
    <PageHeader eyebrow={`Academic year ${year}`} title={me?.teacherOnly ? "Subject & homeroom results" : "Results inbox"} />
    {busy && <Loader2 className="mb-3 h-5 w-5 animate-spin text-primary" />}
    {me?.isAdmin && <>
      <div className="sticky top-0 z-10 mb-5 border-y border-border bg-background py-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={filters.grade} onValueChange={(v) => changeFilter("grade", v)}><SelectTrigger aria-label="Results grade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All grades</SelectItem>{[9,10,11,12].map((g) => <SelectItem key={g} value={String(g)}>Grade {g}</SelectItem>)}</SelectContent></Select>
          <Select value={filters.section} onValueChange={(v) => changeFilter("section", v)}><SelectTrigger aria-label="Results section"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All sections</SelectItem>{[...new Set(classes.filter((c) => filters.grade === "all" || c.grade === Number(filters.grade)).map((c) => c.section))].sort().map((section) => <SelectItem key={section} value={section}>Section {section}</SelectItem>)}</SelectContent></Select>
          <Select value={filters.semester} onValueChange={(v) => changeFilter("semester", v)}><SelectTrigger aria-label="Results semester"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Both semesters</SelectItem><SelectItem value="1">Semester 1</SelectItem><SelectItem value="2">Semester 2</SelectItem></SelectContent></Select>
          <Select value={filters.status} onValueChange={(v) => changeFilter("status", v)}><SelectTrigger aria-label="Results status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="submitted">Waiting for approval</SelectItem><SelectItem value="approved">Published</SelectItem><SelectItem value="returned">Returned</SelectItem><SelectItem value="all">All statuses</SelectItem></SelectContent></Select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{visible.length} class submissions · {publishable.length} selected</p><Button disabled={busy || !publishable.length} onClick={() => {
          if (!confirm(`Publish ${publishable.length} selected class submissions to students?`)) return;
          void run(() => supabase.from("result_submissions").update({ status: "approved", reviewed_at: new Date().toISOString() }).in("id", publishable.map((r) => r.id)).eq("status", "submitted").eq("academic_year", year), "Selected results published to students").then(() => setSelected([]));
        }}><Check /> Publish selected ({publishable.length})</Button></div>
      </div>
      <div className="overflow-x-auto border border-border rounded-md"><table className="w-full text-sm"><thead className="bg-muted text-left text-xs text-muted-foreground"><tr>
        <th className="p-3"><Checkbox aria-label="Select all waiting submissions" disabled={!visible.some((r) => r.status === "submitted")} checked={publishable.length > 0 && publishable.length === visible.filter((r) => r.status === "submitted").length} onCheckedChange={(v) => setSelected(v === true ? visible.filter((r) => r.status === "submitted").map((r) => r.id) : [])} /></th><th className="p-3">Class</th><th className="p-3">Semester</th><th className="p-3">Status</th><th className="p-3">Review note</th><th className="p-3">Actions</th></tr></thead><tbody>
        {visible.map((r) => <tr key={r.id} className="border-t border-border hover:bg-muted/20"><td className="p-3"><Checkbox aria-label={`Select Grade ${r.grade}${r.section} semester ${r.semester}`} disabled={r.status !== "submitted" || busy} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected((old) => v === true ? [...old, r.id] : old.filter((id) => id !== r.id))} /></td><td className="p-3 font-semibold whitespace-nowrap">Grade {r.grade} · {r.section}</td><td className="p-3">{r.semester}</td><td className={`p-3 whitespace-nowrap ${r.status === "approved" ? "text-success" : r.status === "submitted" ? "text-gold" : "text-muted-foreground"}`}>{r.status === "approved" ? "Published" : r.status === "submitted" ? "Waiting for approval" : "Returned"}{r.note && <p className="mt-1 text-xs text-muted-foreground">{r.note}</p>}</td><td className="p-3"><Input aria-label={`Review note Grade ${r.grade}${r.section} semester ${r.semester}`} className="min-w-36" value={notes[r.id] ?? r.admin_note ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} /></td><td className="p-3"><div className="flex gap-1">
          <Button variant="ghost" size="icon" title="Review marks and rank" aria-label={`Review Grade ${r.grade}${r.section} semester ${r.semester}`} onClick={() => setPreview({ grade: r.grade, section: r.section, semester: r.semester })}><Eye /></Button>
          <Button size="icon" title="Approve and publish" aria-label={`Publish Grade ${r.grade}${r.section} semester ${r.semester}`} disabled={busy || r.status !== "submitted"} onClick={() => run(() => supabase.from("result_submissions").update({ status: "approved", admin_note: notes[r.id] ?? r.admin_note, reviewed_at: new Date().toISOString() }).eq("id", r.id).eq("status", "submitted"), "Published to students")}><Check /></Button>
          <Button variant="outline" size="icon" title="Return to homeroom teacher" aria-label={`Return Grade ${r.grade}${r.section} semester ${r.semester}`} disabled={busy || r.status === "returned"} onClick={() => run(() => supabase.from("result_submissions").update({ status: "returned", admin_note: notes[r.id] ?? r.admin_note, reviewed_at: new Date().toISOString() }).eq("id", r.id), "Returned to homeroom teacher")}><Undo2 /></Button>
        </div></td></tr>)}
        {!visible.length && <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">No submissions match these filters.</td></tr>}
      </tbody></table></div>
    </>}
    {!classes.length && <p className="text-muted-foreground">No assigned classes yet.</p>}
    {!me?.isAdmin && classes.map((c) => {
      const assignment = mine.find((a) => a.grade === c.grade && a.section === c.section);
      const homeroom = !!assignment?.is_homeroom;
      const allSubjects = subjectsFor(subjects, c.grade, defaultStream(c.grade, c.section));
      const visibleSubjects = me?.teacherOnly && !homeroom ? allSubjects.filter((s) => assignment?.teacher_subjects.some((a) => a.subject_id === s.id)) : allSubjects;
      return <section key={`${c.grade}${c.section}`} className="mb-8 border-t border-border pt-5">
        <div className="mb-4 flex items-center gap-3"><h2 className="text-2xl">Grade {c.grade}{c.section}</h2>{me?.teacherOnly && <span className="text-xs text-gold">{homeroom ? "Homeroom" : "Subject teacher"}</span>}</div>
        {[1, 2].map((sem) => {
          const classSub = subs.find((r) => r.grade === c.grade && r.section === c.section && r.semester === sem);
          const locked = classSub?.status === "submitted" || classSub?.status === "approved";
          const k = `${c.grade}-${c.section}-${sem}`;
          const accepted = allSubjects.filter((s) => subjectSubs.some((r) => r.grade === c.grade && r.section === c.section && r.semester === sem && r.subject_id === s.id && r.status === "accepted")).length;
          return <div key={sem} className="mb-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg">Semester {sem}</h3>
              <span className="text-xs text-muted-foreground">{classSub?.status === "approved" ? "Published" : classSub?.status === "submitted" ? "Waiting for admin" : classSub?.status === "returned" ? "Returned by admin" : `${accepted}/${allSubjects.length} subjects accepted`}</span>
            </div>
            {classSub?.admin_note && <p className="mb-3 text-sm text-gold">Admin: {classSub.admin_note}</p>}
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted text-muted-foreground text-left text-xs"><tr><th className="p-3">Subject</th><th className="p-3">Status / review</th><th className="p-3">Actions</th></tr></thead><tbody>
              {visibleSubjects.map((s) => {
                const sub = subjectSubs.find((r) => r.grade === c.grade && r.section === c.section && r.semester === sem && r.subject_id === s.id);
                const owns = assignment?.teacher_subjects.some((a) => a.subject_id === s.id);
                const key = `${k}-${s.id}`;
                const action = (a: "submit" | "accept" | "return") => run(() => supabase.rpc("subject_workflow", { _grade: c.grade, _section: c.section, _semester: sem, _subject: s.id, _action: a, _note: notes[key] ?? "" }), a === "submit" ? "Sent to homeroom teacher" : a === "accept" ? "Subject accepted" : "Returned to subject teacher");
                return <tr key={s.id} className="border-b border-border"><td className="p-3 font-medium">{s.name}</td><td className="p-3"><p className={sub?.status === "accepted" ? "text-success" : "text-muted-foreground"}>{sub?.status === "submitted" ? "Waiting for homeroom" : sub?.status ?? "Not sent"}</p>{sub?.note && <p className="text-xs text-muted-foreground">{sub.note}</p>}{sub?.review_note && <p className="text-xs text-gold">{sub.review_note}</p>}</td><td className="p-3"><div className="flex flex-wrap gap-2">
                  {me?.teacherOnly && <Input aria-label={`Note ${s.name} ${c.grade}${c.section} semester ${sem}`} className="h-8 w-40 text-xs" placeholder="Note" value={notes[key] ?? ""} onChange={(e) => setNotes({ ...notes, [key]: e.target.value })} />}
                  {owns && <Button size="sm" disabled={busy || locked || (!!sub && sub.status !== "returned")} onClick={() => action("submit")}><Send /> Send to homeroom</Button>}
                  {homeroom && sub && <><Button size="sm" disabled={busy || locked || sub.status !== "submitted"} onClick={() => action("accept")}><Check /> Accept</Button><Button variant="outline" size="sm" disabled={busy || locked || sub.status === "returned"} onClick={() => action("return")}><Undo2 /> Return</Button></>}
                </div></td></tr>;
              })}
            </tbody></table></div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(homeroom || me?.isStaff) && <Button variant="outline" size="sm" onClick={() => setPreview({ grade: c.grade, section: c.section, semester: sem })}><Eye /> Review marks & rank</Button>}
              {(homeroom || me?.isAdmin) && <Input aria-label={`Class note ${c.grade}${c.section} semester ${sem}`} className="h-9 w-52 text-xs" placeholder="Class review note" value={notes[k] ?? ""} onChange={(e) => setNotes({ ...notes, [k]: e.target.value })} />}
              {homeroom && <Button size="sm" disabled={busy || locked || !allSubjects.length || accepted !== allSubjects.length} onClick={() => run(() => supabase.rpc("forward_class_results", { _grade: c.grade, _section: c.section, _semester: sem, _note: notes[k] ?? "" }), "Sent to admin")}><Send /> Send class to admin</Button>}
              {me?.isAdmin && classSub && <><Button size="sm" disabled={busy || classSub.status !== "submitted"} onClick={() => run(() => supabase.from("result_submissions").update({ status: "approved", admin_note: notes[k] ?? "", reviewed_at: new Date().toISOString() }).eq("id", classSub.id), "Published to students")}><Check /> Approve & publish</Button><Button size="sm" variant="outline" disabled={busy || classSub.status === "returned"} onClick={() => run(() => supabase.from("result_submissions").update({ status: "returned", admin_note: notes[k] ?? "", reviewed_at: new Date().toISOString() }).eq("id", classSub.id), "Returned to homeroom teacher")}><Undo2 /> Return class</Button></>}
            </div>
          </div>;
        })}
      </section>;
    })}
    <Dialog open={!!preview} onOpenChange={(o) => { if (!o) setPreview(null); }}><DialogContent className="max-h-[90vh] overflow-auto sm:max-w-5xl"><DialogHeader><DialogTitle>Grade {preview?.grade}{preview?.section} · Semester {preview?.semester}</DialogTitle></DialogHeader>{preview && <ClassReview {...preview} year={year} />}</DialogContent></Dialog>
  </div>;
}

function ClassReview({ grade, section, semester, year }: { grade: number; section: string; semester: number; year: string }) {
  const { data: students = [] } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const list = students.filter((s) => s.grade === grade && s.section === section && s.academic_year === year && s.status === "active");
  const selected = subjectsFor(subjects, grade, defaultStream(grade, section));
  const marks = useClassMarks(list.map((s) => s.id), grade, year);
  const rows = computeClassResults(list, selected, marks.data ?? [], grade, Number(settings?.pass_mark ?? 50));
  if (marks.isLoading) return <p>Loading marks…</p>;
  return <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-muted text-left"><tr><th className="p-2">Student</th>{selected.map((s) => <th key={s.id} className="p-2">{s.code}</th>)}<th className="p-2">Average</th><th className="p-2">Rank</th></tr></thead><tbody>{rows.map((r) => <tr key={r.student.id} className="border-b border-border"><td className="p-2 whitespace-nowrap">{r.student.full_name}</td>{selected.map((s) => <td className="p-2" key={s.id}>{fmt(semester === 1 ? r.cells[s.id]?.sem1 : r.cells[s.id]?.sem2)}</td>)}<td className="p-2">{fmt(semester === 1 ? r.sem1.average : r.sem2.average, 2)}</td><td className="p-2">{semester === 1 ? r.rank.sem1 : r.rank.sem2}</td></tr>)}</tbody></table></div>;
}
