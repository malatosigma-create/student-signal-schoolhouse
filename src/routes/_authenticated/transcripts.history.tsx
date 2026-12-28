import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, Download, FileSpreadsheet, GraduationCap, Loader2, Save, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { RequireRole } from "@/components/app/RequireRole";
import { GlassCard, PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadWorkbook, readWorkbookSheets, type SheetRows } from "@/lib/excel";
import { historicalAcademicYear, historyColumns, parseHistorySheet, type HistoryImport, type HistoryMark } from "@/lib/history";
import { deleteMarks, saveHistoryMarks } from "@/lib/history-store";
import { fetchMarksForStudents, settingsQuery, studentsQuery, subjectsQuery } from "@/lib/queries";
import { computeTranscript, fmt, indexMarks } from "@/lib/results";
import { GRADES, streamLabel, subjectsFor, type Student } from "@/lib/school";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/transcripts/history")({
  head: () => ({
    meta: [
      { title: "Grade 12 Historical Marks — Burka Harbu SSS" },
      { name: "description", content: "Record Grade 9–12 marks for Grade 12 students and import them from Excel." },
      { property: "og:title", content: "Grade 12 Historical Marks — Burka Harbu SSS" },
      { property: "og:description", content: "Record Grade 9–12 marks for Grade 12 students and import them from Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireRole role="staff">
      <HistoryPage />
    </RequireRole>
  ),
});

const cellKey = (subjectId: string, grade: number, semester: number) => `${subjectId}:${grade}:${semester}`;

function HistoryPage() {
  const qc = useQueryClient();
  const { data: students = [] } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const year = settings?.current_academic_year ?? "";
  const grade12 = useMemo(() => students.filter((s) => s.grade === 12 && s.status !== "transferred"), [students]);
  const sections = useMemo(() => [...new Set(grade12.map((s) => s.section))].sort(), [grade12]);
  const [section, setSection] = useState("");
  const [studentId, setStudentId] = useState("");
  const activeSection = section || sections[0] || "";
  const inSection = useMemo(() => grade12.filter((s) => s.section === activeSection).sort((a, b) => a.full_name.localeCompare(b.full_name)), [grade12, activeSection]);
  const student = inSection.find((s) => s.id === studentId) ?? inSection[0];

  const marksQ = useQuery({
    queryKey: ["marks", "student", student?.id],
    enabled: !!student,
    queryFn: () => fetchMarksForStudents(student ? [student.id] : []),
  });
  const saved = useMemo(() => marksQ.data ?? [], [marksQ.data]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const m of saved) next[cellKey(m.subject_id, m.grade, m.semester)] = String(Number(m.score));
    setValues(next);
  }, [saved, student?.id]);

  const transcript = useMemo(() => (student ? computeTranscript(student, subjects, saved) : null), [student, subjects, saved]);
  const savedIndex = useMemo(() => indexMarks(saved), [saved]);
  // Subjects each grade takes, and every subject across the four grades, for the single entry table.
  const gradeSubjects = useMemo(
    () => new Map(GRADES.map((g) => [g as number, new Set(subjectsFor(subjects, g, g >= 11 ? (student?.stream ?? null) : null).map((sub) => sub.id))])),
    [subjects, student?.stream],
  );
  const allSubjects = useMemo(() => subjects.filter((sub) => [...gradeSubjects.values()].some((set) => set.has(sub.id))), [subjects, gradeSubjects]);
  const dirty = student
    ? GRADES.some((g) => subjectsFor(subjects, g, g >= 11 ? student.stream : null).some((sub) => [1, 2].some((sem) => {
        const before = savedIndex.get(`${student.id}:${sub.id}:${g}:${sem}`);
        return (values[cellKey(sub.id, g, sem)] ?? "").trim() !== (before === undefined ? "" : String(before));
      })))
    : false;

  function refresh() {
    qc.invalidateQueries({ queryKey: ["marks"] });
    qc.invalidateQueries({ queryKey: ["cumulative"] });
  }

  async function save() {
    if (!student) return;
    const upserts: HistoryMark[] = [];
    const removals: string[] = [];
    for (const g of GRADES) {
      for (const sub of subjectsFor(subjects, g, g >= 11 ? student.stream : null)) {
        for (const sem of [1, 2] as const) {
          const raw = (values[cellKey(sub.id, g, sem)] ?? "").trim();
          const existing = saved.find((m) => m.subject_id === sub.id && m.grade === g && m.semester === sem);
          if (raw === "") { if (existing) removals.push(existing.id); continue; }
          const score = Number(raw);
          if (Number.isNaN(score) || score < 0 || score > 100) return void toast.error(`Grade ${g} · ${sub.name} · Semester ${sem}: enter a mark from 0 to 100`);
          if (existing && Number(existing.score) === score) continue;
          upserts.push({ student_id: student.id, subject_id: sub.id, grade: g, semester: sem, score, academic_year: historicalAcademicYear(student.academic_year || year, 12, g) });
        }
      }
    }
    if (!upserts.length && !removals.length) return void toast.info("Nothing to save");
    setSaving(true);
    try {
      await saveHistoryMarks(upserts);
      await deleteMarks(removals);
      refresh();
      toast.success(`Saved ${upserts.length} mark${upserts.length === 1 ? "" : "s"}${removals.length ? `, cleared ${removals.length}` : ""} for ${student.full_name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the marks");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Grade 12 · Grades 9 – 12 records"
        title="Historical marks"
        description="Record each Grade 12 student's marks from Grades 9, 10, 11 and 12. Saved marks feed their transcript, cumulative average and ranks straight away."
        actions={<Button asChild variant="ghost"><Link to="/transcripts"><ArrowLeft /> All transcripts</Link></Button>}
      />

      <ImportCard grade12={grade12} sections={sections} year={year} onSaved={refresh} />

      <GlassCard className="mt-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Section</Label>
            <Select value={activeSection} onValueChange={(v) => { setSection(v); setStudentId(""); }}>
              <SelectTrigger aria-label="Grade 12 section" className="w-36"><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>{sections.map((s) => <SelectItem key={s} value={s}>12{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="min-w-[240px] flex-1 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Student</Label>
            <Select value={student?.id ?? ""} onValueChange={setStudentId}>
              <SelectTrigger aria-label="Student" className="w-full"><SelectValue placeholder="Choose a student" /></SelectTrigger>
              <SelectContent>{inSection.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name} · {s.student_code}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={save} disabled={!student || saving || !dirty}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save marks</Button>
          {student && <Button asChild variant="outline"><Link to="/transcripts/$studentId" params={{ studentId: student.id }}><GraduationCap /> Open transcript</Link></Button>}
        </div>
        {student && transcript && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Chip label="Stream" value={streamLabel(student.stream)} />
            {transcript.years.map((y) => <Chip key={y.grade} label={`Grade ${y.grade}`} value={fmt(y.annualAverage, 2)} />)}
            <Chip label="Cumulative avg" value={fmt(transcript.cumulativeAverage, 2)} gold />
          </div>
        )}
      </GlassCard>

      {!grade12.length && <p className="mt-6 text-sm text-muted-foreground">There are no Grade 12 students yet.</p>}
      {student && (
        <GlassCard className="mt-4 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th rowSpan={2} className="px-4 py-2 text-left align-bottom">Subject</th>
                  {GRADES.map((g) => (
                    <th key={g} colSpan={2} className="border-l border-glass-border px-2 pt-3 text-center">
                      <span className="text-sm font-semibold normal-case tracking-normal text-foreground">Grade {g}</span>
                      <span className="ml-2 normal-case tracking-normal text-gold">{historicalAcademicYear(student.academic_year || year, 12, g)}</span>
                    </th>
                  ))}
                </tr>
                <tr>
                  {GRADES.flatMap((g) => [1, 2].map((sem) => (
                    <th key={`${g}-${sem}`} className={cn("px-1 py-2 text-center font-medium", sem === 1 && "border-l border-glass-border")}>Sem {sem === 1 ? "I" : "II"}</th>
                  )))}
                </tr>
              </thead>
              <tbody>
                {allSubjects.map((sub) => (
                  <tr key={sub.id} className="border-t border-glass-border/60">
                    <td className="px-4 py-1.5">{sub.name}</td>
                    {GRADES.flatMap((g) => [1, 2].map((sem) => {
                      const k = cellKey(sub.id, g, sem);
                      const v = values[k] ?? "";
                      const bad = v.trim() !== "" && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > 100);
                      const taught = gradeSubjects.get(g)?.has(sub.id) ?? false;
                      return (
                        <td key={k} className={cn("px-1 py-1.5", sem === 1 && "border-l border-glass-border")}>
                          {taught ? (
                            <Input inputMode="decimal" aria-label={`Grade ${g} ${sub.name} semester ${sem}`} value={v} disabled={marksQ.isLoading}
                              onChange={(e) => setValues((cur) => ({ ...cur, [k]: e.target.value }))}
                              className={cn("h-8 min-w-14 px-1 text-center tabular", bad && "border-destructive text-destructive")} />
                          ) : <p className="text-center text-muted-foreground">—</p>}
                        </td>
                      );
                    }))}
                  </tr>
                ))}
                {transcript && (
                  <tr className="border-t border-glass-border bg-muted/30 font-semibold">
                    <td className="px-4 py-2">Average</td>
                    {transcript.years.flatMap((y) => [y.sem1Average, y.sem2Average].map((avg, i) => (
                      <td key={`${y.grade}-${i}`} className={cn("px-1 py-2 text-center tabular", i === 0 && "border-l border-glass-border")}>{fmt(avg, 2)}</td>
                    )))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="border-t border-glass-border px-4 py-2 text-xs text-muted-foreground">One row per subject, all four grades side by side. A dash marks a subject that grade does not take. Averages update after you save.</p>
        </GlassCard>
      )}
    </div>
  );
}

function Chip({ label, value, gold = false }: { label: string; value: string; gold?: boolean }) {
  return (
    <span className={cn("rounded-full border px-3 py-1", gold ? "border-gold/40 bg-gold/10 text-gold" : "border-glass-border text-muted-foreground")}>
      {label} <span className={cn("font-semibold tabular", !gold && "text-foreground")}>{value}</span>
    </span>
  );
}

function ImportCard({ grade12, sections, year, onSaved }: { grade12: Student[]; sections: string[]; year: string; onSaved: () => void }) {
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<"template" | "read" | "save" | null>(null);
  const [preview, setPreview] = useState<(HistoryImport & { file: string }) | null>(null);

  async function template() {
    setBusy("template");
    try {
      const marks = indexMarks(await fetchMarksForStudents(grade12.map((s) => s.id)));
      const sheets = sections.map((sec) => {
        const list = grade12.filter((s) => s.section === sec).sort((a, b) => a.student_code.localeCompare(b.student_code));
        const columns = historyColumns(subjects, list[0]?.stream ?? null);
        const rows: SheetRows = [
          ["Student ID", "Full Name", "Section", ...columns.map((c) => c.header)],
          ...list.map((s) => [s.student_code, s.full_name, `12${s.section}`, ...columns.map((c) => marks.get(`${s.id}:${c.subject.id}:${c.grade}:${c.semester}`) ?? null)]),
        ];
        return { name: `12${sec}`, rows, widths: [14, 32, 9, ...columns.map(() => 12)] };
      });
      if (!sheets.length) return void toast.error("There are no Grade 12 students to put in the template");
      await downloadWorkbook("grade-12-transcript-import-template.xlsx", sheets);
      toast.success("Template downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the template");
    } finally {
      setBusy(null);
    }
  }

  async function read(file: File | undefined) {
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) return void toast.error("Choose an Excel file (.xlsx)");
    setBusy("read");
    try {
      const sheets = await readWorkbookSheets(file);
      const parsed = sheets
        .filter((s) => s.rows.some((r) => r.some((c) => String(c ?? "").toLowerCase().replace(/[^a-z]/g, "") === "studentid")))
        .map((s) => parseHistorySheet(s.rows, { students: grade12, subjects, currentYear: year, sheet: s.name }));
      if (!parsed.length) return void toast.error('No sheet has a "Student ID" column. Start from the downloaded template.');
      setPreview({
        file: file.name,
        marks: parsed.flatMap((p) => p.marks),
        errors: parsed.flatMap((p) => p.errors),
        students: parsed.reduce((a, p) => a + p.students, 0),
      });
    } catch {
      toast.error("That file could not be read");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function saveImport() {
    if (!preview?.marks.length) return;
    setBusy("save");
    try {
      const count = await saveHistoryMarks(preview.marks);
      onSaved();
      toast.success(`Imported ${count} marks for ${preview.students} students`);
      setPreview(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The import could not be saved");
    } finally {
      setBusy(null);
    }
  }

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); };

  return (
    <GlassCard className="p-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <FileSpreadsheet className="h-6 w-6 text-gold" />
          <h2 className="mt-2 text-lg font-semibold">Excel bulk import</h2>
          <p className="mt-1 text-sm text-muted-foreground">The template lists every Grade 12 student with one column per grade, semester and subject, such as “G9 S1 ENG”. Fill in the marks and upload it back.</p>
          <Button variant="gold" className="mt-4" onClick={template} disabled={!!busy}>{busy === "template" ? <Loader2 className="animate-spin" /> : <Download />} Download Grade 12 Transcript Import Template</Button>
        </div>
        <div>
          <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
            className={cn("flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors", over ? "border-primary bg-primary/10" : "border-glass-border hover:border-primary/60")}>
            {busy === "read" ? <Loader2 className="h-7 w-7 animate-spin text-primary" /> : <UploadCloud className="h-7 w-7 text-primary" />}
            <span className="text-sm font-medium">Drop the filled Excel file here, or click to choose it</span>
            <span className="text-xs text-muted-foreground">Student IDs and marks are checked before anything is saved</span>
          </button>
          <input ref={input} type="file" accept=".xlsx,.xls" className="hidden" aria-label="Historical marks Excel file" onChange={(e) => void read(e.target.files?.[0])} />
        </div>
      </div>
      {preview && (
        <div className="mt-4 rounded-2xl border border-glass-border p-4" role="status">
          <p className="text-sm"><span className="font-semibold">{preview.file}</span> — <span className="text-primary">{preview.marks.length} valid marks</span> for {preview.students} students{preview.errors.length ? <>, <span className="text-warning">{preview.errors.length} problem{preview.errors.length === 1 ? "" : "s"} skipped</span></> : null}.</p>
          {preview.errors.length > 0 && (
            <ul className="mt-2 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-warning">
              {preview.errors.slice(0, 100).map((e, i) => <li key={i}>{e}</li>)}
              {preview.errors.length > 100 && <li>…and {preview.errors.length - 100} more</li>}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={saveImport} disabled={!preview.marks.length || busy === "save"}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} Save {preview.marks.length} marks</Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
