import { RequireRole } from "@/components/app/RequireRole";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, Printer, Download, Loader2 } from "lucide-react";
import { cumulativeQuery, fetchMarksForStudents, settingsQuery, studentsQuery, subjectsQuery, usePhotoUrl } from "@/lib/queries";
import { rankBy } from "@/lib/grading";
import { computeTranscript } from "@/lib/results";
import { TranscriptDocument, TranscriptFormatPicker, TranscriptLayoutPickers } from "@/components/app/TranscriptDocument";
import { logoStyle, type TableLayout, type TranscriptFormat } from "@/lib/documents";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/transcripts/$studentId")({
  head: () => ({
    meta: [
      { title: "Official Transcript — Burka Harbu SSS" },
      { name: "description", content: "Grade 9–12 cumulative official transcript." },
      { property: "og:title", content: "Official Transcript — Burka Harbu SSS" },
      { property: "og:description", content: "Grade 9–12 cumulative official transcript." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireRole role="staff">
      <TranscriptPage />
    </RequireRole>
  ),
});

function TranscriptPage() {
  const { studentId } = Route.useParams();
  const [format, setFormat] = useState<TranscriptFormat>("standard");
  const [scholarshipLayout, setScholarshipLayout] = useState<TableLayout>("consolidated");
  const [standardLayout, setStandardLayout] = useState<TableLayout>("by-grade");
  const [downloading, setDownloading] = useState(false);
  const { data: students = [], isLoading } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const { data: cum } = useQuery(cumulativeQuery);
  const marksQ = useQuery({
    queryKey: ["marks", "student", studentId],
    queryFn: () => fetchMarksForStudents([studentId]),
  });
  const student = students.find((s) => s.id === studentId);
  const { data: photoUrl, isLoading: photoLoading } = usePhotoUrl(student?.photo_path);
  const passMark = Number(settings?.pass_mark ?? 50);

  const transcript = useMemo(
    () => (student ? computeTranscript(student, subjects, marksQ.data ?? []) : null),
    [student, subjects, marksQ.data],
  );

  const rank = useMemo(() => {
    if (!student || !cum) return null;
    const cohort = students.filter(
      (s) => s.status !== "transferred" && (s.grade === student.grade) && (s.status === student.status) && (s.stream ?? null) === (student.stream ?? null),
    );
    const r = rankBy(cohort, (s) => cum.get(s.id)?.avg ?? null);
    return { rank: r.get(student) ?? null, of: cohort.filter((s) => cum.has(s.id)).length };
  }, [student, students, cum]);

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!student || !transcript) {
    return (
      <div className="glass rounded-2xl p-10 text-center">
        <p>Student not found.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/transcripts">Back</Link></Button>
      </div>
    );
  }

  const verifyUrl = `${window.location.origin}/verify/${student.verification_token}`;
  const school = { name: settings?.school_name ?? "Burka Harbu Special Secondary School", local: settings?.school_name_local ?? "", principal: settings?.principal_name ?? "", registrar: settings?.registrar_name ?? "", logo: logoStyle(settings?.document_logo) };
  const document = { scholarshipLayout, standardLayout, photoUrl: photoUrl ?? null, student, transcript, school, passMark, format, verifyUrl, rank };
  async function download() {
    setDownloading(true);
    try {
      const pdf = await import("@/lib/pdf");
      pdf.downloadBlob(await pdf.transcriptPdf(document), `transcript-${studentId}-${format}.pdf`);
    } catch { toast.error("Could not create the transcript PDF"); }
    finally { setDownloading(false); }
  }
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="ghost"><Link to="/transcripts"><ArrowLeft /> All transcripts</Link></Button>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <TranscriptFormatPicker value={format} onChange={setFormat} />
          <TranscriptLayoutPickers format={format} standard={standardLayout} onStandard={setStandardLayout} scholarship={scholarshipLayout} onScholarship={setScholarshipLayout} />
          <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
          <Button onClick={download} disabled={downloading || marksQ.isLoading || (!!student.photo_path && photoLoading)}>{downloading ? <Loader2 className="animate-spin" /> : <Download />} PDF</Button>
        </div>
      </div>
      {marksQ.isLoading ? <p className="text-muted-foreground">Loading transcript…</p> : <TranscriptDocument {...document} />}
    </div>
  );
}
