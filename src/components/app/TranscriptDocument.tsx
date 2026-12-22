import { QRCodeSVG } from "qrcode.react";
import { User } from "lucide-react";
import { gradeScaleNote, graduationRemark } from "@/lib/grading";
import { fmt, type ReportCard, type Transcript, type TranscriptYear } from "@/lib/results";
import { genderLabel, streamLabel } from "@/lib/school";
import { consolidatedTranscript, LOCAL_HEADLINE, transcriptSchoolName, type TableLayout, type TranscriptFormat } from "@/lib/documents";
import type { DocSchool } from "@/lib/pdf";
import { PaperLogo } from "./Emblem";
import { SignatureBox } from "./DocHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function TranscriptFormatPicker({ value, onChange }: { value: TranscriptFormat; onChange: (v: TranscriptFormat) => void }) {
  return (
    <Select value={value} onValueChange={(v) => { if (v === "standard" || v === "scholarship" || v === "combined") onChange(v); }}>
      <SelectTrigger aria-label="Transcript format" className="w-full sm:w-64"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="standard">Standard transcript</SelectItem>
        <SelectItem value="scholarship">Scholarship transcript</SelectItem>
        <SelectItem value="combined">Both in one document</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function TableLayoutPicker({ value, onChange, label }: { value: TableLayout; onChange: (v: TableLayout) => void; label: string }) {
  return <Select value={value} onValueChange={(v) => { if (v === "consolidated" || v === "by-grade") onChange(v); }}>
    <SelectTrigger aria-label={label} className="w-full sm:w-56"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="consolidated">One table</SelectItem><SelectItem value="by-grade">Separate grade tables</SelectItem></SelectContent>
  </Select>;
}

/** Table layout choices for whichever transcript formats are on screen. */
export function TranscriptLayoutPickers({ format, standard, onStandard, scholarship, onScholarship }: {
  format: TranscriptFormat; standard: TableLayout; onStandard: (v: TableLayout) => void; scholarship: TableLayout; onScholarship: (v: TableLayout) => void;
}) {
  const both = format === "combined";
  return <>
    {format !== "scholarship" && <label className="flex w-full flex-col gap-1 sm:w-auto">
      {both && <span className="text-[11px] text-muted-foreground">Standard tables</span>}
      <TableLayoutPicker label="Standard table layout" value={standard} onChange={onStandard} />
    </label>}
    {format !== "standard" && <label className="flex w-full flex-col gap-1 sm:w-auto">
      {both && <span className="text-[11px] text-muted-foreground">Scholarship tables</span>}
      <TableLayoutPicker label="Scholarship table layout" value={scholarship} onChange={onScholarship} />
    </label>}
  </>;
}

/** Enrollment details printed in the identification block; the portal card carries only the basics. */
export type TranscriptStudent = ReportCard["student"] & {
  admission_number?: string | null;
  date_of_birth?: string | null;
  admission_date?: string | null;
};

export type TranscriptDocumentProps = {
  scholarshipLayout?: TableLayout;
  standardLayout?: TableLayout;
  photoUrl?: string | null;
  student: TranscriptStudent;
  transcript: Transcript;
  school: DocSchool;
  passMark: number;
  format: TranscriptFormat;
  verifyUrl: string;
  rank?: { rank: number | null; of: number } | null;
};

export function TranscriptDocument(props: TranscriptDocumentProps) {
  const variants = props.format === "combined" ? [false, true] : [props.format === "scholarship"];
  return (
    <div className="space-y-8 overflow-x-auto print:space-y-0 print:overflow-visible">
      {variants.map((scholarship, index) => (
        <TranscriptSheet key={String(scholarship)} {...props} scholarship={scholarship} last={index === variants.length - 1} />
      ))}
    </div>
  );
}

function TranscriptSheet({ student, transcript, school, passMark, verifyUrl, rank, scholarshipLayout, standardLayout, photoUrl, scholarship, last }: TranscriptDocumentProps & { scholarship: boolean; last: boolean }) {
  const name = transcriptSchoolName(school.name, scholarship);
  const subjects = [...new Map(transcript.years.flatMap((y) => y.rows.map((r) => [r.subject.id, r.subject] as const))).values()];
  const issued = new Date();
  const annual = (grade: number) => fmt(transcript.years.find((y) => y.grade === grade)?.annualAverage, 2);
  return (
    <article aria-label={scholarship ? "Scholarship transcript" : "Standard transcript"} className={`paper-sheet transcript-sheet relative mx-auto flex w-[210mm] min-h-[297mm] flex-col p-[10mm] print:min-h-0 print:w-auto print:p-0 ${last ? "" : "print-break"}`}>
      <header className="flex items-center gap-4 border-b-2 border-paper-accent pb-3">
        {!scholarship && <PaperLogo logo={school.logo} className="h-[22mm] w-[22mm] shrink-0" />}
        <div className="min-w-0 flex-1 text-center">
          {!scholarship && <p className="text-[9px] uppercase tracking-[0.28em] text-paper-muted">{(school.local || LOCAL_HEADLINE).toUpperCase()}</p>}
          <h1 className="mt-0.5 font-display text-[21px] font-bold uppercase leading-tight text-paper-accent">{name}</h1>
          <p className="mt-1 font-display text-[14px] font-semibold text-paper-gold">{scholarship ? "Academic Transcript · Grades 9 – 12" : "Official Academic Transcript · Grades 9 – 12"}</p>
          <p className="mt-0.5 text-[10px] text-paper-muted">Secondary School Cumulative Record</p>
        </div>
        {!scholarship && <div className="w-[22mm] shrink-0" aria-hidden="true" />}
      </header>

      <section aria-label="Student identification" className="my-3 grid grid-cols-[23mm_minmax(0,1fr)_auto] items-start gap-4">
        <div className="flex h-[28mm] w-[23mm] items-center justify-center overflow-hidden border border-paper-border bg-paper-tint text-paper-muted">
          {photoUrl ? <img src={photoUrl} alt={`${student.full_name} photo`} className="h-full w-full object-cover" /> : <User aria-label="Student photo" className="h-9 w-9" strokeWidth={1.5} />}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[10px]">
          <Info label="Full legal name" value={student.full_name} wide />
          <Info label="Student ID" value={student.student_code} />
          <Info label="Admission No." value={student.admission_number || "—"} />
          <Info label="Sex" value={genderLabel(student.gender)} />
          <Info label="Date of birth" value={student.date_of_birth || "—"} />
          <Info label="Stream" value={streamLabel(student.stream)} />
          <Info label="Admission date" value={student.admission_date || "—"} />
        </dl>
        {verifyUrl ? <div className="text-center">
          <QRCodeSVG value={verifyUrl} size={76} level="M" bgColor="transparent" fgColor="currentColor" className="text-paper-accent" />
          <p className="mt-1 text-[7px] uppercase tracking-[0.12em] text-paper-muted">Scan to verify</p>
        </div> : <div />}
      </section>

      {consolidatedTranscript(scholarship, scholarshipLayout, standardLayout) ? (
        <table className="doc-table text-[9px] tabular">
          <thead>
            <tr><th className="text-left">Subject</th>{transcript.years.map((y) => <th key={y.grade}>Grade {y.grade}<span className="block text-[8px] font-normal">{y.academicYear || "—"}</span></th>)}</tr>
          </thead>
          <tbody>
            {subjects.map((sub) => <tr key={sub.id}><td>{sub.name}</td>{transcript.years.map((y) => <td className="text-center" key={y.grade}>{fmt(y.rows.find((r) => r.subject.id === sub.id)?.annual)}</td>)}</tr>)}
            <tr><td className="font-semibold">Average</td>{transcript.years.map((y) => <td className="text-center font-semibold" key={y.grade}>{fmt(y.annualAverage, 2)}</td>)}</tr>
          </tbody>
        </table>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {transcript.years.map((y) => <GradeTable key={y.grade} year={y} />)}
        </div>
      )}

      <section aria-label="Summary" className="mt-3 grid grid-cols-8 border border-paper-border text-center">
        {[9, 10, 11, 12].map((g) => <Summary key={g} label={`Grade ${g}`} value={annual(g)} />)}
        <Summary label="Cumulative avg" value={fmt(transcript.cumulativeAverage, 2)} tint />
        <Summary label="GPA (4.0)" value={fmt(transcript.gpa, 2)} tint />
        <Summary label="Rank" value={rank?.rank ? `${rank.rank} / ${rank.of}` : "—"} tint />
        <Summary label="Years" value={`${transcript.yearsCompleted} / 4`} />
      </section>
      <p className="mt-2 text-[10px]"><strong>Remark: </strong>{transcript.yearsCompleted < 4 ? `Record in progress (${transcript.yearsCompleted} of 4 years complete)` : graduationRemark(transcript.cumulativeAverage, passMark)}</p>
      <p className="mt-1.5 text-[7.5px] leading-relaxed text-paper-muted">Grading scale: {gradeScaleNote(passMark)} Annual average = mean of Semester I &amp; II averages; cumulative average = mean of the annual averages.</p>

      <section aria-label="Signatures" className="mt-auto grid grid-cols-[1fr_auto_1fr] items-end gap-10 break-inside-avoid pt-5">
        <SignatureBox label="Registrar" name={school.registrar} />
        <div className="flex h-[26mm] w-[26mm] items-center justify-center rounded-full border-2 border-dashed border-paper-accent text-[7px] uppercase tracking-[0.12em] text-paper-muted">Official stamp</div>
        <SignatureBox label="Principal" name={school.principal} />
      </section>
      <footer className="mt-4 flex justify-between gap-4 border-t border-paper-border pt-2 text-[8px] text-paper-muted">
        <span>Transcript no. BH-TR-{student.student_code}-{issued.getFullYear()}</span>
        <span>Issued {issued.toLocaleDateString()} · Not valid without the school stamp and signatures</span>
      </footer>
    </article>
  );
}
function GradeTable({ year }: { year: TranscriptYear }) {
  return (
    <section className="break-inside-avoid">
      <div className="mb-1 flex items-baseline justify-between border-b border-paper-accent pb-0.5">
        <h2 className="font-display text-[13px] font-bold text-paper-accent">Grade {year.grade}</h2>
        <span className="text-[8px] text-paper-muted">{year.academicYear}</span>
      </div>
      <table className="doc-table doc-compact text-[9px] tabular">
        <thead><tr><th className="text-left">Subject</th><th>Sem I</th><th>Sem II</th><th>Avg</th><th>Gr</th></tr></thead>
        <tbody>
          {year.rows.map((r) => <tr key={r.subject.id}><td>{r.subject.name}</td><td className="text-center">{fmt(r.sem1)}</td><td className="text-center">{fmt(r.sem2)}</td><td className="text-center">{fmt(r.annual)}</td><td className="text-center">{r.letter ?? "—"}</td></tr>)}
          <tr><td className="font-semibold">Average</td><td className="text-center font-semibold">{fmt(year.sem1Average, 2)}</td><td className="text-center font-semibold">{fmt(year.sem2Average, 2)}</td><td className="text-center font-semibold">{fmt(year.annualAverage, 2)}</td><td className="text-center">—</td></tr>
        </tbody>
      </table>
    </section>
  );
}
function Info({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? "col-span-2" : ""}><dt className="text-[7.5px] uppercase tracking-[0.08em] text-paper-muted">{label}</dt><dd className={wide ? "font-display text-[14px] font-bold" : "text-[11px] font-semibold"}>{value}</dd></div>;
}
function Summary({ label, value, tint = false }: { label: string; value: string; tint?: boolean }) {
  return <div className={`border-r border-paper-border px-1 py-1.5 last:border-r-0 ${tint ? "bg-paper-tint" : ""}`}><p className="text-[7px] uppercase tracking-[0.06em] text-paper-muted">{label}</p><p className="mt-0.5 text-[11px] font-semibold text-paper-accent">{value}</p></div>;
}
