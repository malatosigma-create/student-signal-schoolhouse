/**
 * Report cards and master rosters as real PDF files (browser only).
 * jsPDF, autotable and JSZip are loaded on demand so they stay out of SSR and the first page load.
 */
import logoBadge from "@/assets/logo.jpg";
import logoInk from "@/assets/logo-ink.png";
import logoLight from "@/assets/logo-light.png";
import { GRADE_SCALE, gradeScaleNote, graduationRemark } from "./grading";
import { fmt, ordinal, type ClassResultRow, type Period, type ReportCard } from "./results";
import { classLabel, genderLabel, streamLabel, type Subject } from "./school";
import { consolidatedTranscript, hasRoster, LOCAL_HEADLINE, transcriptSchoolName, type LogoStyle } from "./documents";
import type { TranscriptDocumentProps } from "@/components/app/TranscriptDocument";

type RGB = [number, number, number];
const NAVY: RGB = [11, 26, 63];
const BLUE: RGB = [29, 78, 216];
const SKY: RGB = [96, 165, 250];
const TINT: RGB = [238, 244, 255];
const ROW: RGB = [246, 249, 255];
const GOLD: RGB = [201, 162, 39];
const RED: RGB = [198, 40, 40];
const GREEN: RGB = [21, 128, 61];
const INK: RGB = [17, 24, 39];
const MUTED: RGB = [100, 116, 139];
const GOLD_INK: RGB = [150, 112, 20];

/** `logo` chooses the round badge with its background (default) or the mark alone on papers. */
export type DocSchool = { name: string; local: string; principal: string; registrar: string; logo?: LogoStyle };

type Images = { badge: string; ink: string; light: string };
let imagesPromise: Promise<Images> | null = null;

async function rasterize(url: string, size: number, type: "image/jpeg" | "image/png"): Promise<string> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = size;
  c.height = Math.round((img.naturalHeight / img.naturalWidth) * size);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Image conversion is unavailable");
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(type, 0.85);
}

/** The emblem as a round badge with transparent corners, so it sits cleanly on white paper and on the navy banner. */
async function circularBadge(url: string, size: number): Promise<string> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Image conversion is unavailable");
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return c.toDataURL("image/png");
}

function loadImages(): Promise<Images> {
  imagesPromise ??= Promise.all([
    circularBadge(logoBadge, 480),
    rasterize(logoInk, 480, "image/png"),
    rasterize(logoLight, 480, "image/png"),
  ]).then(([badge, ink, light]) => ({ badge, ink, light }));
  return imagesPromise;
}

async function portraitImage(url: string): Promise<string> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 230;
  canvas.height = 280;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Student photo conversion is unavailable");
  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  return canvas.toDataURL("image/png");
}

async function libs() {
  const [{ jsPDF, GState }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { jsPDF, GState, autoTable };
}
type Libs = Awaited<ReturnType<typeof libs>>;
type Doc = InstanceType<Libs["jsPDF"]>;

const finalY = (doc: Doc) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
const n = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "-" : fmt(v, d));

function frame(doc: Doc) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(2.4);
  doc.rect(6, 6, w - 12, h - 12);
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.7);
  doc.rect(9.5, 9.5, w - 19, h - 19);
  doc.setFillColor(...GOLD);
  for (const [x, y] of [[8, 8], [w - 12, 8], [8, h - 12], [w - 12, h - 12]] as const) doc.rect(x, y, 4, 4, "F");
}

function watermark(doc: Doc, lib: Libs, img: Images, size: number) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.saveGraphicsState();
  doc.setGState(new lib.GState({ opacity: 0.06 }));
  doc.addImage(img.ink, "PNG", (w - size) / 2, (h - size) / 2 + 8, size, size, "ink", "FAST");
  doc.restoreGraphicsState();
}

function banner(doc: Doc, img: Images, school: DocSchool, title: string, sub: string, badge?: string) {
  const w = doc.internal.pageSize.getWidth();
  const x = 13;
  const bw = w - 26;
  doc.setFillColor(...NAVY);
  doc.roundedRect(x, 13, bw, 33, 2.5, 2.5, "F");
  doc.setFillColor(...BLUE);
  doc.rect(x, 43.5, bw, 2.5, "F");
  if (school.logo === "plain") doc.addImage(img.light, "PNG", x + 4, 15, 27, 27, "light", "FAST");
  else {
    doc.addImage(img.badge, "PNG", x + 4, 15, 27, 27, "badge", "FAST");
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.4);
    doc.circle(x + 17.5, 28.5, 13.5);
  }
  const cx = w / 2;
  doc.setTextColor(...SKY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(school.local.toUpperCase(), cx, 20, { align: "center" });
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(school.name.toUpperCase(), cx, 27.5, { align: "center" });
  doc.setTextColor(...GOLD);
  doc.setFontSize(11);
  doc.text(title, cx, 34.5, { align: "center" });
  doc.setTextColor(203, 213, 225);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(sub, cx, 40, { align: "center" });
  if (badge) {
    doc.setFillColor(...BLUE);
    doc.roundedRect(x + bw - 33, 19, 29, 20, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(6.5);
    doc.text("CLASS", x + bw - 18.5, 24, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(badge, x + bw - 18.5, 33, { align: "center" });
  }
}

function signatures(doc: Doc, y: number, school: DocSchool) {
  const w = doc.internal.pageSize.getWidth();
  const cols = [
    { label: "Homeroom teacher", name: "" },
    { label: "Registrar", name: school.registrar },
    { label: "Principal", name: school.principal },
  ];
  const span = (w - 40) / cols.length;
  cols.forEach((c, i) => {
    const x = 20 + i * span + 6;
    const lw = span - 12;
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.3);
    doc.line(x, y, x + lw, y);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    if (c.name) doc.text(c.name, x + lw / 2, y + 4, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.setFontSize(6.5);
    doc.text(c.label.toUpperCase(), x + lw / 2, y + (c.name ? 8 : 4.5), { align: "center" });
  });
}

function footer(doc: Doc, text: string) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.text(text, w / 2, h - 12.5, { align: "center" });
}

function statBox(doc: Doc, x: number, y: number, w: number, label: string, value: string, sub: string, fill?: RGB) {
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.setFillColor(...(fill ?? ([255, 255, 255] as RGB)));
  doc.roundedRect(x, y, w, 24, 1.5, 1.5, "FD");
  doc.setFillColor(...NAVY);
  doc.rect(x + 0.25, y + 0.25, w - 0.5, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(label.toUpperCase(), x + w / 2, y + 4.4, { align: "center" });
  doc.setTextColor(...(fill ? ([255, 255, 255] as RGB) : NAVY));
  doc.setFontSize(15);
  doc.text(value, x + w / 2, y + 15.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...(fill ? ([240, 253, 244] as RGB) : MUTED));
  doc.text(sub, x + w / 2, y + 21, { align: "center" });
}

function drawReportCard(doc: Doc, lib: Libs, img: Images, card: ReportCard, school: DocSchool) {
  const w = doc.internal.pageSize.getWidth();
  const s = card.student;
  frame(doc);
  watermark(doc, lib, img, 120);
  banner(doc, img, school, "STUDENT REPORT CARD", `Academic year ${card.academicYear}`, `${s.grade}${s.section}`);

  // Student details
  const y0 = 51;
  doc.setFillColor(...TINT);
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y0, w - 28, 25, 2, 2, "FD");
  const fields: [string, string][] = [
    ["Full name", s.full_name],
    ["Student ID", s.student_code],
    ["Sex", genderLabel(s.gender)],
    ["Grade & section", `Grade ${s.grade} - Section ${s.section}`],
    ["Stream", s.grade >= 11 ? streamLabel(s.stream) : "General"],
    ["Class size", `${card.classSize} students`],
  ];
  fields.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 19 + col * ((w - 28) / 2);
    const y = y0 + 7 + row * 7;
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(label.toUpperCase(), x, y);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(value, x + 30, y);
  });

  // Subjects
  lib.autoTable(doc, {
    startY: y0 + 30,
    margin: { left: 14, right: 14 },
    theme: "grid",
    head: [["No", "Subject", "Semester I", "Semester II", "Annual", "Grade"]],
    body: card.subjects.map((r, i) => [String(i + 1), r.name, n(r.sem1), n(r.sem2), n(r.annual), r.letter ?? "-"]),
    foot: [["", "Total", n(card.sem1.total), n(card.sem2.total), n(card.annual.total), ""], ["", "Average", n(card.sem1.average, 2), n(card.sem2.average, 2), n(card.annual.average, 2), ""]],
    styles: { font: "helvetica", fontSize: 9, cellPadding: 1.8, lineColor: NAVY, lineWidth: 0.2, textColor: INK, halign: "center" },
    headStyles: { fillColor: BLUE, textColor: [255, 255, 255], fontStyle: "bold" },
    footStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: ROW },
    columnStyles: { 0: { cellWidth: 11 }, 1: { halign: "left", fontStyle: "bold" }, 5: { cellWidth: 18 } },
    didParseCell: (d) => {
      if (d.section !== "body" || d.column.index < 2 || d.column.index > 4) return;
      const v = Number(d.cell.raw);
      if (!Number.isNaN(v) && v < card.passMark) {
        d.cell.styles.textColor = RED;
        d.cell.styles.fontStyle = "bold";
      }
    },
  });

  // Summary
  let y = finalY(doc) + 6;
  const bw = (w - 28 - 9) / 4;
  const rank = card.annual.rank;
  statBox(doc, 14, y, bw, "Annual total", n(card.annual.total), `Sem I ${n(card.sem1.total)} - Sem II ${n(card.sem2.total)}`);
  statBox(doc, 14 + (bw + 3), y, bw, "Annual average", n(card.annual.average, 2), `Sem I ${n(card.sem1.average, 2)} - Sem II ${n(card.sem2.average, 2)}`);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Rank", rank ? `${ordinal(rank)}` : "-", `out of ${card.classSize}`);
  statBox(
    doc, 14 + (bw + 3) * 3, y, bw, "Result",
    card.pass === null ? "-" : card.pass ? "PASSED" : "FAILED",
    `Pass mark ${card.passMark}`,
    card.pass === null ? undefined : card.pass ? GREEN : RED,
  );
  y += 30;
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.text(`Grading scale: ${GRADE_SCALE.map((g) => `${g.letter} >= ${g.min}`).join("   ")}`, w / 2, y, { align: "center" });

  signatures(doc, Math.max(y + 18, 262), school);
  footer(doc, `${school.name} - Official report card - Generated ${new Date().toLocaleDateString()}`);
}

function pdfName(card: ReportCard) {
  return `${card.student.student_code} ${card.student.full_name}`.replace(/[\\/:*?"<>|]/g, "-") + ".pdf";
}

export async function reportCardsPdf(cards: ReportCard[], school: DocSchool): Promise<Blob> {
  if (cards.some((c) => !hasRoster(c.student.grade))) throw new Error("Grade 12 receives transcripts, not report cards");
  const [lib, img] = await Promise.all([libs(), loadImages()]);
  const doc = new lib.jsPDF({ unit: "mm", format: "a4", compress: true });
  cards.forEach((c, i) => {
    if (i > 0) doc.addPage();
    drawReportCard(doc, lib, img, c, school);
  });
  return doc.output("blob");
}

/** One PDF per student, in a folder per class. */
export async function reportCardsZip(
  groups: { folder: string; cards: ReportCard[] }[],
  school: DocSchool,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  if (groups.some((g) => g.cards.some((c) => !hasRoster(c.student.grade)))) throw new Error("Grade 12 receives transcripts, not report cards");
  const [lib, img, { default: JSZip }] = await Promise.all([libs(), loadImages(), import("jszip")]);
  const zip = new JSZip();
  const total = groups.reduce((a, g) => a + g.cards.length, 0);
  let done = 0;
  for (const g of groups) {
    const folder = groups.length > 1 ? zip.folder(g.folder) : zip;
    if (!folder) throw new Error("Could not create the class folder");
    for (const c of g.cards) {
      const doc = new lib.jsPDF({ unit: "mm", format: "a4", compress: true });
      drawReportCard(doc, lib, img, c, school);
      folder.file(pdfName(c), doc.output("arraybuffer"));
      done++;
      if (done % 10 === 0) {
        onProgress?.(done, total);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }
  onProgress?.(total, total);
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

const PERIOD_TITLE: Record<Period, string> = { "1": "SEMESTER I", "2": "SEMESTER II", annual: "ANNUAL" };

export async function rosterPdf(input: {
  rows: ClassResultRow[];
  subjects: Subject[];
  period: Period;
  grade: number;
  section: string;
  stream: string | null;
  academicYear: string;
  passMark: number;
  school: DocSchool;
}): Promise<Blob> {
  if (!hasRoster(input.grade)) throw new Error("Grade 12 receives transcripts, not rosters");
  const { rows, subjects, period, passMark, school } = input;
  const [lib, img] = await Promise.all([libs(), loadImages()]);
  const doc = new lib.jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
  const w = doc.internal.pageSize.getWidth();
  const pick = (r: ClassResultRow) =>
    period === "1" ? { ...r.sem1, rank: r.rank.sem1 } : period === "2" ? { ...r.sem2, rank: r.rank.sem2 } : { ...r.annual, rank: r.rank.annual };
  const cell = (r: ClassResultRow, id: string) => {
    const c = r.cells[id];
    return c ? (period === "1" ? c.sem1 : period === "2" ? c.sem2 : c.annual) : null;
  };
  const passOf = (r: ClassResultRow) => {
    const a = pick(r).average;
    return a === null ? null : a >= passMark;
  };

  const palette = documentPalette();
  quietFrame(doc, palette);
  quietBanner(doc, img, school.name, `${PERIOD_TITLE[period]} MASTER ROSTER`, `${classLabel(input.grade, input.section, input.stream).replace(/·/g, "-")} - Academic year ${input.academicYear}`, palette, true, school.logo !== "plain");
  const subjectCols = subjects.length;
  lib.autoTable(doc, {
    startY: 50,
    margin: { left: 13, right: 13, top: 16, bottom: 16 },
    theme: "grid",
    head: [["No", "ID", "Full name", "Sex", ...subjects.map((s) => s.code), "Total", "Avg", "Rank", "Remark"]],
    body: rows.map((r, i) => {
      const p = pick(r);
      const pass = passOf(r);
      return [
        String(i + 1), r.student.student_code, r.student.full_name, r.student.gender,
        ...subjects.map((s) => n(cell(r, s.id))),
        n(p.total), n(p.average, 2), p.rank ? String(p.rank) : "-", pass === null ? "-" : pass ? "Pass" : "Fail",
      ];
    }),
    styles: { font: "helvetica", fontSize: 7.2, cellPadding: 1.3, lineColor: palette.rule, lineWidth: 0.15, textColor: palette.ink, halign: "center", valign: "middle" },
    headStyles: { fillColor: palette.tint, textColor: palette.accent, fontStyle: "bold" },
    alternateRowStyles: { fillColor: palette.paper },
    columnStyles: { 0: { cellWidth: 7 }, 1: { cellWidth: 17 }, 2: { halign: "left", cellWidth: 44 }, 3: { cellWidth: 7 } },
    didParseCell: (d) => {
      if (d.section !== "body") return;
      const col = d.column.index;
      const total = 4 + subjectCols;
      if (col >= 4 && col < total) {
        const v = Number(d.cell.raw);
        if (!Number.isNaN(v) && v < passMark) {
          d.cell.styles.textColor = RED;
          d.cell.styles.fontStyle = "bold";
        }
      }
      if (col >= total) d.cell.styles.fontStyle = "bold";
      if (col === total + 3) d.cell.styles.textColor = d.cell.raw === "Pass" ? GREEN : d.cell.raw === "Fail" ? RED : INK;
    },
    didDrawPage: () => {
      if (doc.getCurrentPageInfo().pageNumber > 1) quietFrame(doc, palette);
    },
  });

  let y = finalY(doc) + 6;
  if (y > 165) {
    doc.addPage();
    quietFrame(doc, palette);
    y = 20;
  }
  const m = rows.filter((r) => r.student.gender === "M");
  const f = rows.filter((r) => r.student.gender === "F");
  const passed = (list: ClassResultRow[]) => list.filter((r) => passOf(r) === true).length;
  lib.autoTable(doc, {
    startY: y,
    margin: { left: 13 },
    tableWidth: 80,
    theme: "grid",
    head: [["", "Male", "Female", "Total"]],
    body: [
      ["Enrolled", String(m.length), String(f.length), String(rows.length)],
      ["Passed", String(passed(m)), String(passed(f)), String(passed(rows))],
      ["Failed", String(m.length - passed(m)), String(f.length - passed(f)), String(rows.length - passed(rows))],
    ],
    styles: { fontSize: 7.5, cellPadding: 1.2, lineColor: NAVY, lineWidth: 0.15, halign: "center" },
    headStyles: { fillColor: palette.tint, textColor: palette.accent },
    columnStyles: { 0: { halign: "left", fontStyle: "bold" } },
  });
  doc.setPage(doc.getNumberOfPages());
  const sigDoc = doc;
  const sx = 100;
  const span = (w - sx - 15) / 3;
  ["Homeroom teacher", "Registrar", "Principal"].forEach((label, i) => {
    const x = sx + i * span + 5;
    const name = label === "Registrar" ? school.registrar : label === "Principal" ? school.principal : "";
    sigDoc.setDrawColor(...NAVY);
    sigDoc.setLineWidth(0.3);
    sigDoc.line(x, y + 16, x + span - 10, y + 16);
    sigDoc.setTextColor(...INK);
    sigDoc.setFont("helvetica", "bold");
    sigDoc.setFontSize(8);
    if (name) sigDoc.text(name, x + (span - 10) / 2, y + 20, { align: "center" });
    sigDoc.setFont("helvetica", "normal");
    sigDoc.setFontSize(6.5);
    sigDoc.setTextColor(...MUTED);
    sigDoc.text(label.toUpperCase(), x + (span - 10) / 2, y + (name ? 24 : 20.5), { align: "center" });
  });
  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p);
    footer(doc, `${school.name} - Pass mark ${passMark} - Page ${p} of ${doc.getNumberOfPages()} - Generated ${new Date().toLocaleDateString()}`);
  }
  return doc.output("blob");
}

type DocumentPalette = { paper: RGB; ink: RGB; accent: RGB; tint: RGB; rule: RGB; muted: RGB };
/** Canvas converts the existing CSS document tokens for jsPDF's RGB API. */
function documentPalette(): DocumentPalette {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("PDF colors are unavailable");
  const css = getComputedStyle(document.documentElement);
  const color = (name: string): RGB => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css.getPropertyValue(name).trim();
    ctx.fillRect(0, 0, 1, 1);
    const pixel = ctx.getImageData(0, 0, 1, 1).data;
    return [pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0];
  };
  return { paper: color("--paper"), ink: color("--paper-foreground"), accent: color("--paper-accent"), tint: color("--paper-tint"), rule: color("--paper-rule"), muted: color("--paper-muted") };
}

function quietFrame(doc: Doc, palette: DocumentPalette) {
  doc.setDrawColor(...palette.rule);
  doc.setLineWidth(0.3);
  doc.rect(8, 8, doc.internal.pageSize.getWidth() - 16, doc.internal.pageSize.getHeight() - 16);
}

function quietBanner(doc: Doc, img: Images, name: string, title: string, sub: string, palette: DocumentPalette, emblem: boolean, originalBadge = false) {
  const w = doc.internal.pageSize.getWidth();
  if (emblem) doc.addImage(originalBadge ? img.badge : img.ink, "PNG", 15, 15, 22, 22, originalBadge ? "badge" : "quiet-ink", "FAST");
  if (emblem && originalBadge) {
    doc.setDrawColor(...palette.rule);
    doc.setLineWidth(0.3);
    doc.circle(26, 26, 11);
  }
  doc.setTextColor(...palette.accent);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(name, w / 2, 22, { align: "center" });
  doc.setFontSize(10);
  doc.text(title, w / 2, 30, { align: "center" });
  doc.setTextColor(...palette.muted);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(sub, w / 2, 37, { align: "center" });
  doc.setDrawColor(...palette.rule);
  doc.line(14, 43, w - 14, 43);
}

export async function transcriptPdf(input: TranscriptDocumentProps): Promise<Blob> {
  const [lib, img, qr] = await Promise.all([libs(), loadImages(), import("qrcode")]);
  const palette = documentPalette();
  const doc = new lib.jsPDF({ unit: "mm", format: "a4", compress: true });
  const variants = input.format === "combined" ? [false, true] : [input.format === "scholarship"];
  const qrImage = input.verifyUrl ? await qr.toDataURL(input.verifyUrl, { width: 240, margin: 0 }) : null;
  const photo = input.photoUrl ? await portraitImage(input.photoUrl) : null;
  const W = 210;
  const L = 12;
  const R = W - 12;
  const issued = new Date();
  for (const [index, scholarship] of variants.entries()) {
    if (index) doc.addPage();
    const { student, transcript, school } = input;
    const name = transcriptSchoolName(school.name, scholarship);

    // Header
    if (!scholarship) {
      const plain = school.logo === "plain";
      doc.addImage(plain ? img.ink : img.badge, "PNG", L, 10, 24, 24, plain ? "quiet-ink" : "badge", "FAST");
    }
    const cx = W / 2;
    // The standard header is centred in the space to the right of the emblem.
    const hx = scholarship ? cx : (L + 26 + R) / 2;
    if (!scholarship) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...palette.muted);
      doc.text((school.local || LOCAL_HEADLINE).toUpperCase().split("").join(" "), hx, 14, { align: "center" });
    }
    doc.setFont("times", "bold");
    doc.setFontSize(scholarship ? 18 : 16);
    doc.setTextColor(...palette.accent);
    doc.text(name.toUpperCase(), hx, 22, { align: "center" });
    doc.setFontSize(12.5);
    doc.setTextColor(...GOLD_INK);
    doc.text(scholarship ? "Academic Transcript - Grades 9 - 12" : "Official Academic Transcript - Grades 9 - 12", hx, 29, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.muted);
    doc.text("Secondary School Cumulative Record", hx, 34, { align: "center" });
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.6);
    doc.line(L, 38, R, 38);

    // Student identification: photo, details, QR
    const top = 42;
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.25);
    doc.setFillColor(...palette.tint);
    doc.rect(L, top, 23, 28, "FD");
    if (photo) doc.addImage(photo, "PNG", L, top, 23, 28);
    else {
      doc.setDrawColor(...palette.muted);
      doc.setLineWidth(0.5);
      doc.circle(L + 11.5, top + 11, 3.2);
      doc.ellipse(L + 11.5, top + 20.5, 5.5, 3.6);
    }
    const info = (label: string, value: string, x: number, y: number, big = false) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6);
      doc.setTextColor(...palette.muted);
      doc.text(label.toUpperCase(), x, y);
      doc.setFont(big ? "times" : "helvetica", "bold");
      doc.setFontSize(big ? 12 : 9);
      doc.setTextColor(...palette.ink);
      doc.text(doc.splitTextToSize(value, big ? 120 : 55)[0] ?? "", x, y + (big ? 4.6 : 3.8));
    };
    const c1 = L + 28;
    const c2 = c1 + 62;
    info("Full legal name", student.full_name, c1, top + 2.5, true);
    info("Student ID", student.student_code, c1, top + 12);
    info("Admission No.", student.admission_number || "-", c2, top + 12);
    info("Sex", genderLabel(student.gender), c1, top + 19.5);
    info("Date of birth", student.date_of_birth || "-", c2, top + 19.5);
    info("Stream", streamLabel(student.stream), c1, top + 27);
    info("Admission date", student.admission_date || "-", c2, top + 27);
    if (qrImage) {
      doc.addImage(qrImage, "PNG", R - 22, top + 1, 22, 22);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.5);
      doc.setTextColor(...palette.muted);
      doc.text("SCAN TO VERIFY", R - 11, top + 26.5, { align: "center" });
    }

    const baseStyles = { font: "helvetica", fontSize: 7, cellPadding: { top: 0.75, bottom: 0.75, left: 1.4, right: 1.4 }, lineColor: palette.accent, lineWidth: 0.12, textColor: palette.ink };
    const headStyles = { fillColor: palette.accent, textColor: [255, 255, 255] as RGB, fontStyle: "bold" as const };
    const bold = (d: { section: string; row: { index: number }; table: { body: unknown[] }; cell: { styles: { fontStyle: string } } }) => {
      if (d.section === "body" && d.row.index === d.table.body.length - 1) d.cell.styles.fontStyle = "bold";
    };
    let bottom = 79;
    if (consolidatedTranscript(scholarship, input.scholarshipLayout, input.standardLayout)) {
      const subjects = [...new Map(transcript.years.flatMap((y) => y.rows.map((r) => [r.subject.id, r.subject] as const))).values()];
      lib.autoTable(doc, {
        startY: 79, margin: { left: L, right: W - R }, theme: "grid",
        head: [["Subject", ...transcript.years.map((y) => `Grade ${y.grade}${y.academicYear ? `\n${y.academicYear}` : ""}`)]],
        body: [
          ...subjects.map((s) => [s.name, ...transcript.years.map((y) => n(y.rows.find((r) => r.subject.id === s.id)?.annual))]),
          ["Average", ...transcript.years.map((y) => n(y.annualAverage, 2))],
        ],
        styles: { ...baseStyles, fontSize: 8, halign: "center" }, headStyles, alternateRowStyles: { fillColor: palette.tint },
        columnStyles: { 0: { halign: "left", cellWidth: 62 } },
        didParseCell: bold,
      });
      bottom = finalY(doc);
    } else {
      let rowTop = 79;
      let rowBottom = rowTop;
      const colW = (R - L - 6) / 2;
      for (const [i, year] of transcript.years.entries()) {
        if (i > 0 && i % 2 === 0) rowTop = rowBottom + 4;
        const x = i % 2 === 0 ? L : L + colW + 6;
        doc.setFont("times", "bold");
        doc.setFontSize(10.5);
        doc.setTextColor(...palette.accent);
        doc.text(`Grade ${year.grade}`, x, rowTop + 3);
        if (year.academicYear) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.5);
          doc.setTextColor(...palette.muted);
          doc.text(year.academicYear, x + colW, rowTop + 3, { align: "right" });
        }
        doc.setDrawColor(...palette.accent);
        doc.setLineWidth(0.3);
        doc.line(x, rowTop + 4.2, x + colW, rowTop + 4.2);
        lib.autoTable(doc, {
          startY: rowTop + 5.4, margin: { left: x, right: 12, bottom: 12 }, tableWidth: colW, theme: "grid",
          head: [["Subject", "Sem I", "Sem II", "Avg", "Gr"]],
          body: [
            ...year.rows.map((r) => [r.subject.name, n(r.sem1), n(r.sem2), n(r.annual), r.letter ?? "-"]),
            ["Average", n(year.sem1Average, 2), n(year.sem2Average, 2), n(year.annualAverage, 2), "-"],
          ],
          styles: { ...baseStyles, halign: "center" }, headStyles, alternateRowStyles: { fillColor: palette.tint },
          columnStyles: { 0: { halign: "left", cellWidth: colW - 4 * 11 }, 1: { cellWidth: 11 }, 2: { cellWidth: 11 }, 3: { cellWidth: 11 }, 4: { cellWidth: 11 } },
          didParseCell: bold,
        });
        rowBottom = Math.max(rowBottom, finalY(doc));
        bottom = rowBottom;
      }
    }
    if (bottom > 228) { doc.addPage(); bottom = 14; }

    // Summary bar: eight columns
    const annual = (g: number) => n(transcript.years.find((y) => y.grade === g)?.annualAverage, 2);
    lib.autoTable(doc, {
      startY: bottom + 4, margin: { left: L, right: W - R }, theme: "grid",
      head: [["GRADE 9", "GRADE 10", "GRADE 11", "GRADE 12", "CUMULATIVE AVG", "GPA (4.0)", "RANK", "YEARS"]],
      body: [[annual(9), annual(10), annual(11), annual(12), n(transcript.cumulativeAverage, 2), n(transcript.gpa, 2), input.rank?.rank ? `${input.rank.rank} / ${input.rank.of}` : "-", `${transcript.yearsCompleted} / 4`]],
      styles: { ...baseStyles, fontSize: 9, halign: "center", fontStyle: "bold", textColor: palette.accent, cellPadding: 1.4 },
      headStyles: { fillColor: [255, 255, 255] as RGB, textColor: palette.muted, fontStyle: "normal", fontSize: 6 },
      didParseCell: (d) => { if (d.column.index >= 4 && d.column.index <= 6) d.cell.styles.fillColor = palette.tint; },
    });
    let y = finalY(doc) + 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.ink);
    doc.text("Remark:", L, y);
    doc.setFont("helvetica", "normal");
    doc.text(transcript.yearsCompleted < 4 ? `Record in progress (${transcript.yearsCompleted} of 4 years complete)` : graduationRemark(transcript.cumulativeAverage, input.passMark), L + 14, y);
    y += 4.5;
    doc.setFontSize(6.2);
    doc.setTextColor(...palette.muted);
    const scale = `Grading scale: ${gradeScaleNote(input.passMark).replace(/–/g, "-").replace(/ · /g, " | ")} Annual average = mean of Semester I & II averages; cumulative average = mean of the annual averages.`;
    const scaleLines = doc.splitTextToSize(scale, R - L) as string[];
    doc.text(scaleLines, L, y);
    y += scaleLines.length * 2.8;

    // Signatures and stamp
    const signY = Math.min(274, Math.max(262, y + 22));
    const lineW = 62;
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.3);
    for (const [label, person, x] of [["REGISTRAR", school.registrar, L], ["PRINCIPAL", school.principal, R - lineW]] as const) {
      doc.line(x, signY, x + lineW, signY);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...palette.ink);
      if (person) doc.text(person, x + lineW / 2, signY + 4, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...palette.muted);
      doc.text(label, x + lineW / 2, signY + (person ? 8 : 5), { align: "center" });
    }
    doc.setLineDashPattern([1.6, 1.2], 0);
    doc.setLineWidth(0.45);
    doc.circle(cx, signY - 6, 12.5);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(5.5);
    doc.text("OFFICIAL STAMP", cx, signY - 5.3, { align: "center" });

    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.2);
    doc.line(L, 286, R, 286);
    doc.setFontSize(6.5);
    doc.setTextColor(...palette.muted);
    doc.text(`Transcript no. BH-TR-${student.student_code}-${issued.getFullYear()}`, L, 290);
    doc.text(`Issued ${issued.toLocaleDateString()} - Not valid without the school stamp and signatures`, R, 290, { align: "right" });
  }
  return doc.output("blob");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const reportCardFileName = pdfName;
