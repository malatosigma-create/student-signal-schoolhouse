import { QRCodeSVG } from "qrcode.react";
import { GRADE_SCALE, graduationRemark } from "@/lib/grading";
import { fmt, type ReportCard, type Transcript } from "@/lib/results";
import { genderLabel, streamLabel } from "@/lib/school";
import { consolidatedTranscript, transcriptSchoolName, type ScholarshipLayout, type TranscriptFormat } from "@/lib/documents";
import type { DocSchool } from "@/lib/pdf";
import { Emblem } from "./Emblem";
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

export function ScholarshipLayoutPicker({ value, onChange }: { value: ScholarshipLayout; onChange: (v: ScholarshipLayout) => void }) {
  return <Select value={value} onValueChange={(v) => { if (v === "consolidated" || v === "by-grade") onChange(v); }}>
    <SelectTrigger aria-label="Scholarship table layout" className="w-full sm:w-52"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="consolidated">One table</SelectItem><SelectItem value="by-grade">Separate grade tables</SelectItem></SelectContent>
  </Select>;
}

export type TranscriptDocumentProps = {
  scholarshipLayout?: ScholarshipLayout;
  photoUrl?: string | null;
  student: ReportCard["student"];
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

function TranscriptSheet({ student, transcript, school, passMark, verifyUrl, rank, scholarshipLayout, photoUrl, scholarship, last }: TranscriptDocumentProps & { scholarship: boolean; last: boolean }) {
  const name = transcriptSchoolName(school.name, scholarship);
  const subjects = [...new Map(transcript.years.flatMap((y) => y.rows.map((r) => [r.subject.id, r.subject] as const))).values()];
  const issued = new Date();
  return (
    <article aria-label={scholarship ? "Scholarship transcript" : "Standard transcript"} className={`paper-sheet transcript-sheet relative mx-auto w-[210mm] min-h-[297mm] p-[10mm] print:min-h-0 print:w-auto print:p-0 ${last ? "" : "print-break"}`}>
      <header className="flex items-center gap-4 border-b-2 border-paper-accent pb-4">
        {!scholarship && <Emblem variant="ink" className="h-16 w-16 shrink-0" />}
        <div className="min-w-0 flex-1 text-center">
          {!scholarship && <p className="text-[9px] uppercase text-paper-muted">{school.local}</p>}
          <h1 className="mt-1 font-sans text-[18px] font-semibold leading-snug text-paper-accent">{name}</h1>
          <p className="mt-2 text-[12px] font-semibold uppercase text-paper-accent">{scholarship ? "Academic Transcript · Scholarship Applications" : "Official Academic Transcript"}</p>
          <p className="mt-1 text-[10px] text-paper-muted">Secondary school record · Grades 9–12</p>
        </div>
      </header>
      <section className="my-4 flex items-start justify-between gap-4">
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 text-[10px]">
          <Info label="Student name" value={student.full_name} wide />
          <Info label="Student ID" value={student.student_code} />
          <Info label="Sex" value={genderLabel(student.gender)} />
          <Info label="Grade / section" value={`${student.grade} / ${student.section}`} />
          <Info label="Stream" value={streamLabel(student.stream)} />
        </dl>
        <div className="shrink-0 text-center">
          <div className="mb-2 flex h-[28mm] w-[23mm] items-center justify-center overflow-hidden border border-paper-border bg-paper-tint text-[9px] text-paper-muted">
            {photoUrl ? <img src={photoUrl} alt={`${student.full_name} photo`} className="h-full w-full object-cover" /> : "Student photo"}
          </div>
        {verifyUrl && <div className="text-center">
          <QRCodeSVG value={verifyUrl} size={64} level="M" bgColor="transparent" fgColor="currentColor" className="text-paper-accent" />
          <p className="mt-1 text-[8px] text-paper-muted">Verify record</p>
        </div>}
        </div>
      </section>
      {consolidatedTranscript(scholarship, scholarshipLayout) ? (
        <table className="transcript-table transcript-compact text-[9px] tabular">
          <thead>
            <tr><th rowSpan={scholarship ? 1 : 2} className="text-left">Subject</th>{transcript.years.map((y) => <th key={y.grade} colSpan={scholarship ? 1 : 4}>Grade {y.grade}<span className="block text-[8px] font-normal">{y.academicYear || "—"}</span></th>)}</tr>
            {!scholarship && <tr>{transcript.years.flatMap((y) => ["I", "II", "Avg", "Gr"].map((label) => <th key={`${y.grade}-${label}`}>{label}</th>))}</tr>}
          </thead>
          <tbody>{subjects.map((sub) => <tr key={sub.id}><td>{sub.name}</td>{transcript.years.flatMap((y) => {
            const row = y.rows.find((r) => r.subject.id === sub.id);
            const values = scholarship ? [fmt(row?.annual)] : [fmt(row?.sem1), fmt(row?.sem2), fmt(row?.annual), row?.letter ?? "—"];
            return values.map((v, i) => <td className="text-center" key={`${y.grade}-${i}`}>{v}</td>);
          })}</tr>)}</tbody>
          <tfoot><tr><td>Average</td>{transcript.years.flatMap((y) => (scholarship ? [fmt(y.annualAverage, 2)] : [fmt(y.sem1Average, 2), fmt(y.sem2Average, 2), fmt(y.annualAverage, 2), ""]).map((v, i) => <td className="text-center" key={`${y.grade}-${i}`}>{v}</td>))}</tr></tfoot>
        </table>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {transcript.years.map((y) => <section key={y.grade} className="break-inside-avoid">
            <div className="mb-1 flex items-baseline justify-between"><h2 className="font-sans text-[12px] font-semibold text-paper-accent">Grade {y.grade}</h2><span className="text-[9px] text-paper-muted">{y.academicYear || "—"}</span></div>
            <table className="transcript-table transcript-compact text-[9px] tabular">
              <thead><tr><th className="text-left">Subject</th><th>I</th><th>II</th><th>Avg</th><th>Gr</th></tr></thead>
              <tbody>{y.rows.map((r) => <tr key={r.subject.id}><td>{r.subject.name}</td><td className="text-center">{fmt(r.sem1)}</td><td className="text-center">{fmt(r.sem2)}</td><td className="text-center">{fmt(r.annual)}</td><td className="text-center">{r.letter ?? "—"}</td></tr>)}</tbody>
              <tfoot><tr><td className="font-semibold">Average</td><td className="text-center">{fmt(y.sem1Average, 2)}</td><td className="text-center">{fmt(y.sem2Average, 2)}</td><td className="text-center font-semibold">{fmt(y.annualAverage, 2)}</td><td /></tr></tfoot>
            </table>
          </section>)}
        </div>
      )}
      <section className="mt-4 grid grid-cols-4 border border-paper-border text-center text-[10px]">
        <Summary label="Cumulative average" value={fmt(transcript.cumulativeAverage, 2)} />
        <Summary label="GPA (4.0)" value={fmt(transcript.gpa, 2)} />
        <Summary label="Cumulative class rank" value={rank?.rank ? `${rank.rank} / ${rank.of}` : "—"} />
        <Summary label="Years recorded" value={`${transcript.yearsCompleted} / 4`} />
      </section>
      <p className="mt-2 text-[10px]"><strong>Remark: </strong>{transcript.yearsCompleted < 4 ? `Record in progress (${transcript.yearsCompleted} of 4 years recorded)` : graduationRemark(transcript.cumulativeAverage, passMark)}</p>
      <p className="mt-2 text-[8px] leading-relaxed text-paper-muted">Grading scale: {GRADE_SCALE.map((g) => `${g.letter} ≥${g.min}`).join(" · ")}. Pass mark: {passMark}/100. Annual average: mean of semester averages. Cumulative average: mean of annual averages.</p>
      <section className="mt-5 grid grid-cols-3 items-end gap-8 break-inside-avoid">
        <SignatureBox label="Registrar" name={school.registrar} />
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-dashed border-paper-border text-[9px] text-paper-muted">Official stamp</div>
        <SignatureBox label="Principal" name={school.principal} />
      </section>
      <footer className="mt-5 flex justify-between gap-4 border-t border-paper-border pt-2 text-[8px] text-paper-muted">
        <span>BH-TR-{student.student_code}-{issued.getFullYear()}</span>
        <span>Issued {issued.toLocaleDateString()} · Valid only with stamp and signatures</span>
      </footer>
    </article>
  );
}
function Info({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? "col-span-2" : ""}><dt className="text-[8px] uppercase text-paper-muted">{label}</dt><dd className="mt-0.5 font-semibold">{value}</dd></div>;
}
function Summary({ label, value }: { label: string; value: string }) {
  return <div className="border-r border-paper-border p-2 last:border-r-0"><p className="text-[8px] text-paper-muted">{label}</p><p className="mt-1 text-[12px] font-semibold text-paper-accent">{value}</p></div>;
}