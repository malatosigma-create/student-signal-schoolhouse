import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Award, BarChart3, GraduationCap, Percent, Presentation, TrendingDown, TrendingUp, Trophy, Users } from "lucide-react";
import { GlassCard, PageHeader } from "@/components/app/PageHeader";
import { supabase } from "@/integrations/supabase/client";
import { useStaff } from "@/hooks/use-staff";
import {
  atRisk, averageCumulativeGpa, bandCounts, genderSplit, GRADE_BANDS, groupStats, schoolResults, subjectRanking, subjectStats, topPerformers,
  type GradeBand, type GroupStats,
} from "@/lib/analytics";
import { settingsQuery, studentsQuery, subjectsQuery } from "@/lib/queries";
import { fmt, type ClassResultRow } from "@/lib/results";
import { fetchAll, GRADES, type Mark, type Subject } from "@/lib/school";
import { myTeachingQuery } from "@/lib/teacher-workflow";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Burka Harbu SSS" },
      { name: "description", content: "Pass rates, averages, grade bands and top performers for the school, a homeroom class or a teacher's subjects." },
      { property: "og:title", content: "Analytics — Burka Harbu SSS" },
      { property: "og:description", content: "Pass rates, averages, grade bands and top performers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

const BAND_LABEL: Record<GradeBand, string> = { A: "A+ / A", B: "B+ / B", C: "C+ / C", D: "D", F: "F" };
const BAND_TONE: Record<GradeBand, string> = { A: "bg-success", B: "bg-primary", C: "bg-gold", D: "bg-warning", F: "bg-destructive" };
const pct = (v: number | null) => (v === null ? "—" : `${fmt(v, 1)}%`);

function AnalyticsPage() {
  const { data: me } = useStaff();
  const { data: settings } = useQuery(settingsQuery);
  const { data: students = [], isLoading: studentsLoading } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { data: teaching = [] } = useQuery({ ...myTeachingQuery, enabled: !!me?.teacherOnly });
  const year = settings?.current_academic_year ?? "";
  const passMark = Number(settings?.pass_mark ?? 50);
  const staffView = !!me?.isStaff;

  // Staff read every year (for cumulative GPA); teachers read this year's marks they are allowed to see.
  const marksQ = useQuery({
    queryKey: ["marks", "analytics", staffView ? "all" : year],
    enabled: !!me && !!year,
    queryFn: () => fetchAll<Mark>((from, to) => {
      const q = supabase.from("marks").select("*");
      return (staffView ? q : q.eq("academic_year", year)).order("id").range(from, to);
    }),
  });
  const teachersQ = useQuery({
    queryKey: ["teachers", "count"],
    enabled: staffView,
    queryFn: async () => {
      const { count, error } = await supabase.from("teachers").select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const active = useMemo(() => students.filter((s) => s.status === "active"), [students]);
  const allMarks = useMemo(() => marksQ.data ?? [], [marksQ.data]);
  const rows = useMemo(
    () => schoolResults(active, subjects, allMarks.filter((m) => m.academic_year === year), passMark),
    [active, subjects, allMarks, year, passMark],
  );
  const loading = studentsLoading || marksQ.isLoading || !me;

  return (
    <div>
      <PageHeader
        eyebrow={year ? `Academic year ${year}` : "Analytics"}
        title={staffView ? "School analytics" : "My class analytics"}
        description={staffView
          ? "Enrolment, pass rates, subject performance and top students across the school."
          : "Results for your homeroom class and the subjects you teach."}
      />
      {loading ? (
        <p className="text-muted-foreground">Loading analytics…</p>
      ) : staffView ? (
        <AdminView rows={rows} passMark={passMark} teachers={teachersQ.data ?? null} gpa={averageCumulativeGpa(active, subjects, allMarks)} subjects={subjects} />
      ) : (
        <TeacherView rows={rows} passMark={passMark} teaching={teaching} subjects={subjects} />
      )}
    </div>
  );
}

function NoResults({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-glass-border px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof Users; label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad" | undefined }) {
  return (
    <GlassCard className="p-5">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground"><Icon className="h-4 w-4 text-primary" /> {label}</div>
      <p className={cn("mt-2 font-display text-3xl font-semibold tabular", tone === "good" && "text-success", tone === "warn" && "text-warning", tone === "bad" && "text-destructive")}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </GlassCard>
  );
}

function Section({ title, hint, children, className }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <GlassCard className={cn("p-5", className)}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </GlassCard>
  );
}

/** Horizontal bar on a 0–100 scale. */
function Bar({ value, tone = "bg-primary", max = 100 }: { value: number | null; tone?: string; max?: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/60">
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${value === null || max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100))}%` }} />
    </div>
  );
}

const passTone = (rate: number | null, passMark = 50) => (rate === null ? undefined : rate >= 75 ? "good" : rate >= passMark ? "warn" : "bad");
const averageTone = (avg: number | null, passMark: number) => (avg === null ? "bg-muted" : avg >= passMark ? "bg-success" : "bg-destructive");

function Bands({ scores, unit }: { scores: (number | null)[]; unit: string }) {
  const counts = bandCounts(scores);
  const total = GRADE_BANDS.reduce((a, b) => a + counts[b], 0);
  if (!total) return <NoResults>No results recorded yet.</NoResults>;
  const max = Math.max(...GRADE_BANDS.map((b) => counts[b]));
  return (
    <ul className="space-y-2.5">
      {GRADE_BANDS.map((b) => (
        <li key={b} className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm">
          <span className="font-medium">{BAND_LABEL[b]}</span>
          <Bar value={counts[b]} max={max} tone={BAND_TONE[b]} />
          <span className="text-right text-xs text-muted-foreground tabular">{counts[b]} {unit} · {Math.round((counts[b] / total) * 100)}%</span>
        </li>
      ))}
    </ul>
  );
}

function StatRow({ label, stats, passMark, onClick, selected }: { label: string; stats: GroupStats; passMark: number; onClick?: () => void; selected?: boolean }) {
  const body = (
    <>
      <span className="font-medium">{label}</span>
      <Bar value={stats.average} tone={averageTone(stats.average, passMark)} />
      <span className="text-right tabular">{fmt(stats.average, 1)}</span>
      <span className={cn("text-right tabular", stats.passRate !== null && (stats.passRate >= 75 ? "text-success" : stats.passRate >= 50 ? "text-warning" : "text-destructive"))}>{pct(stats.passRate)}</span>
      <span className="text-right text-xs text-muted-foreground tabular">{stats.scored}/{stats.enrolled}</span>
    </>
  );
  const cls = "grid w-full grid-cols-[4.5rem_minmax(1.5rem,1fr)_3rem_3.75rem_3.5rem] items-center gap-3 rounded-lg px-2 py-2 text-left text-sm";
  return onClick
    ? <button type="button" onClick={onClick} aria-pressed={selected} className={cn(cls, "transition-colors hover:bg-sidebar-accent", selected && "bg-primary/15 ring-1 ring-primary/40")}>{body}</button>
    : <div className={cls}>{body}</div>;
}

function StatHeader({ first }: { first: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(1.5rem,1fr)_3rem_3.75rem_3.5rem] gap-3 px-2 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
      <span>{first}</span><span>Average</span><span className="text-right">Avg</span><span className="text-right">Pass</span><span className="text-right">Marked</span>
    </div>
  );
}

function AdminView({ rows, passMark, teachers, gpa, subjects }: { rows: ClassResultRow[]; passMark: number; teachers: number | null; gpa: number | null; subjects: Subject[] }) {
  const [grade, setGrade] = useState<number>(9);
  const school = groupStats(rows, passMark);
  const male = rows.filter((r) => r.student.gender === "M").length;
  const female = rows.length - male;
  const ranking = subjectRanking(rows, subjects, passMark);
  const best = ranking[0];
  const worst = ranking.length > 1 ? ranking[ranking.length - 1] : undefined;
  const gradeRows = rows.filter((r) => r.student.grade === grade);
  const sections = [...new Set(gradeRows.map((r) => r.student.section))].sort();

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi icon={Users} label="Enrolled students" value={String(school.enrolled)} sub="Active this year" />
        <Kpi icon={Presentation} label="Active teachers" value={teachers === null ? "—" : String(teachers)} />
        <Kpi icon={Percent} label="School pass rate" value={pct(school.passRate)} sub={`${school.scored} students with results · pass mark ${passMark}`} tone={passTone(school.passRate)} />
        <Kpi icon={GraduationCap} label="Avg cumulative GPA" value={fmt(gpa, 2)} sub="4.0 scale, all years on record" />
        <Kpi icon={Users} label="Gender ratio" value={`${male} : ${female}`} sub={rows.length ? `Male ${Math.round((male / rows.length) * 100)}% · Female ${Math.round((female / rows.length) * 100)}%` : "Male : Female"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Grade comparison" hint="Choose a grade to compare its sections.">
          <StatHeader first="Grade" />
          {GRADES.map((g) => <StatRow key={g} label={`Grade ${g}`} stats={groupStats(rows.filter((r) => r.student.grade === g), passMark)} passMark={passMark} onClick={() => setGrade(g)} selected={g === grade} />)}
        </Section>
        <Section title={`Grade ${grade} sections`} hint="Average, pass rate and students with results in each section.">
          {sections.length ? (
            <>
              <StatHeader first="Section" />
              {sections.map((s) => <StatRow key={s} label={`${grade}${s}`} stats={groupStats(gradeRows.filter((r) => r.student.section === s), passMark)} passMark={passMark} />)}
            </>
          ) : <NoResults>No students in Grade {grade}.</NoResults>}
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Subject performance" hint="School-wide average in each subject.">
          {ranking.length ? (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                {best && <div className="rounded-xl border border-success/40 bg-success/10 p-3"><p className="flex items-center gap-1.5 text-xs text-success"><TrendingUp className="h-3.5 w-3.5" /> Highest scoring</p><p className="mt-1 font-semibold">{best.subject.name}</p><p className="text-sm tabular text-muted-foreground">Average {fmt(best.average, 1)}</p></div>}
                {worst && <div className="rounded-xl border border-warning/40 bg-warning/10 p-3"><p className="flex items-center gap-1.5 text-xs text-warning"><TrendingDown className="h-3.5 w-3.5" /> Lowest scoring</p><p className="mt-1 font-semibold">{worst.subject.name}</p><p className="text-sm tabular text-muted-foreground">Average {fmt(worst.average, 1)}</p></div>}
              </div>
              <ul className="space-y-2">
                {ranking.map((s) => (
                  <li key={s.subject.id} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3rem_4rem] items-center gap-3 text-sm">
                    <span className="truncate">{s.subject.name}</span>
                    <Bar value={s.average} tone={averageTone(s.average, passMark)} />
                    <span className="text-right tabular">{fmt(s.average, 1)}</span>
                    <span className="text-right text-xs text-muted-foreground tabular">{pct(s.passRate)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <NoResults>No marks recorded for this year yet.</NoResults>}
        </Section>
        <Section title="Grade band distribution" hint="Students by their average this year.">
          <Bands scores={rows.map((r) => r.annual.average)} unit="students" />
        </Section>
      </div>

      <Section title="Top performers" hint="The five highest averages in each grade.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {GRADES.map((g) => {
            const top = topPerformers(rows.filter((r) => r.student.grade === g), 5);
            return (
              <div key={g} className="rounded-xl border border-glass-border p-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Trophy className="h-4 w-4" /> Grade {g}</p>
                {top.length ? (
                  <ol className="mt-2 space-y-1.5 text-sm">
                    {top.map((r, i) => (
                      <li key={r.student.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-2">
                        <span className="text-xs text-muted-foreground tabular">{i + 1}</span>
                        <span className="truncate">{r.student.full_name} <span className="text-xs text-muted-foreground">{g}{r.student.section}</span></span>
                        <span className="font-semibold tabular text-success">{fmt(r.annual.average, 2)}</span>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-2 text-xs text-muted-foreground">No results yet.</p>}
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

type Teaching = { id: string; grade: number; section: string; is_homeroom: boolean; teacher_subjects: { subject_id: string }[] }[];

function TeacherView({ rows, passMark, teaching, subjects }: { rows: ClassResultRow[]; passMark: number; teaching: Teaching; subjects: Subject[] }) {
  const homerooms = teaching.filter((c) => c.is_homeroom);
  const subjectIds = [...new Set(teaching.flatMap((c) => c.teacher_subjects.map((s) => s.subject_id)))];
  const mine = subjects.filter((s) => subjectIds.includes(s.id));
  if (!teaching.length) return <NoResults>No classes are assigned to you yet. Ask the school admin to assign your classes and subjects.</NoResults>;

  return (
    <div className="space-y-6">
      {homerooms.map((c) => <HomeroomPanel key={c.id} label={`${c.grade}${c.section}`} rows={rows.filter((r) => r.student.grade === c.grade && r.student.section === c.section)} passMark={passMark} />)}
      {mine.map((subject) => {
        const classes = teaching.filter((c) => c.teacher_subjects.some((s) => s.subject_id === subject.id));
        const scoped = classes.map((c) => ({ label: `${c.grade}${c.section}`, rows: rows.filter((r) => r.student.grade === c.grade && r.student.section === c.section) }));
        const all = subjectStats(scoped.flatMap((c) => c.rows), subject, passMark);
        return (
          <section key={subject.id} aria-label={`${subject.name} analytics`} className="space-y-4">
            <h2 className="flex items-center gap-2 text-xl font-semibold"><BarChart3 className="h-5 w-5 text-primary" /> {subject.name} <span className="text-sm font-normal text-muted-foreground">· {scoped.map((c) => c.label).join(", ")}</span></h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon={TrendingUp} label="Average mark" value={fmt(all.average, 1)} sub={`${all.count} students marked`} />
              <Kpi icon={Percent} label="Pass rate" value={pct(all.passRate)} sub={`Pass mark ${passMark}`} tone={passTone(all.passRate)} />
              <Kpi icon={Award} label="Highest mark" value={fmt(all.highest, 1)} tone="good" />
              <Kpi icon={TrendingDown} label="Lowest mark" value={fmt(all.lowest, 1)} tone={all.lowest !== null && all.lowest < passMark ? "bad" : undefined} />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Section title="Section comparison" hint="Average and pass rate in each section you teach.">
                <StatHeader first="Section" />
                {scoped.map((c) => {
                  const s = subjectStats(c.rows, subject, passMark);
                  return <StatRow key={c.label} label={c.label} passMark={passMark} stats={{ enrolled: c.rows.length, scored: s.count, average: s.average, passRate: s.passRate }} />;
                })}
              </Section>
              <Section title="Grade bands" hint="How many students scored in each band.">
                <Bands scores={scoped.flatMap((c) => c.rows.map((r) => r.cells[subject.id]?.annual ?? null))} unit="students" />
              </Section>
            </div>
          </section>
        );
      })}
      {!homerooms.length && !mine.length && <NoResults>No subjects are assigned to you yet.</NoResults>}
    </div>
  );
}

function HomeroomPanel({ label, rows, passMark }: { label: string; rows: ClassResultRow[]; passMark: number }) {
  const stats = groupStats(rows, passMark);
  const split = genderSplit(rows, passMark);
  const risk = atRisk(rows, passMark);
  const ranked = topPerformers(rows, rows.length);
  return (
    <section aria-label={`Homeroom ${label} analytics`} className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Users className="h-5 w-5 text-gold" /> Homeroom class {label}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Users} label="Students" value={String(stats.enrolled)} sub={`${stats.scored} with results`} />
        <Kpi icon={Percent} label="Class pass rate" value={pct(stats.passRate)} sub={`Pass mark ${passMark}`} tone={passTone(stats.passRate)} />
        <Kpi icon={TrendingUp} label="Class average" value={fmt(stats.average, 1)} />
        <Kpi icon={AlertTriangle} label="At-risk students" value={String(risk.length)} sub="Average below the pass mark" tone={risk.length ? "bad" : "good"} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Gender performance" hint="Average and pass rate for boys and girls.">
          <StatHeader first="Group" />
          <StatRow label="Male" stats={split.male} passMark={passMark} />
          <StatRow label="Female" stats={split.female} passMark={passMark} />
        </Section>
        <Section title="Rank distribution" hint="Students by grade band, and the class order.">
          <Bands scores={rows.map((r) => r.annual.average)} unit="students" />
          {ranked.length > 0 && (
            <ol className="mt-4 max-h-56 space-y-1 overflow-y-auto pr-1 text-sm">
              {ranked.map((r) => (
                <li key={r.student.id} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-2">
                  <span className="text-xs text-muted-foreground tabular">{r.rank.annual ?? "—"}</span>
                  <span className="truncate">{r.student.full_name}</span>
                  <span className={cn("tabular", (r.annual.average ?? 0) >= passMark ? "text-success" : "text-destructive")}>{fmt(r.annual.average, 2)}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>
        <Section title="At-risk students" hint="Averages below the pass mark — plan early support." className="xl:col-span-2">
          {risk.length ? (
            <ul className="space-y-1.5 text-sm">
              {risk.map((r) => (
                <li key={r.student.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5">
                  <span className="truncate">{r.student.full_name} <span className="text-xs text-muted-foreground">{r.student.student_code}</span></span>
                  <span className="font-semibold tabular text-destructive">{fmt(r.annual.average, 2)}</span>
                </li>
              ))}
            </ul>
          ) : <NoResults>{stats.scored ? "No student is below the pass mark." : "No results recorded yet."}</NoResults>}
        </Section>
      </div>
    </section>
  );
}
