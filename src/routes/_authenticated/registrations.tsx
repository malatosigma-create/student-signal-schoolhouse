import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { settingsQuery } from "@/lib/queries";
import { useStaff } from "@/hooks/use-staff";
import { RequireRole } from "@/components/app/RequireRole";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription } from "@/components/ui/dialog";
import { fetchAll } from "@/lib/school";
export const Route = createFileRoute("/_authenticated/registrations")({ head: () => ({ meta: [
  { title: "Registrations — Burka Harbu SSS" }, { name: "description", content: "Open registration and review student applications." },
  { property: "og:title", content: "Registrations — Burka Harbu SSS" }, { property: "og:description", content: "Review student registrations." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
]}), component: () => <RequireRole role="staff"><Registrations /></RequireRole> });
function Registrations() {
  const qc = useQueryClient(); const { data: settings } = useQuery(settingsQuery); const { data: me } = useStaff();
  const q = useQuery({ queryKey: ["registrations"], queryFn: () => fetchAll((from, to) => supabase.from("student_registrations").select("*").order("created_at", { ascending: false }).order("id").range(from, to)) });
  const [accepting, setAccepting] = useState<string | null>(null), [code, setCode] = useState(""), [section, setSection] = useState("A"), [busy, setBusy] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["registrations"] }); qc.invalidateQueries({ queryKey: ["students"] }); };
  return <div><PageHeader eyebrow="Student admissions" title="Registrations" description="Open or close student self-registration. Applications stay pending until you accept them." actions={<Button asChild variant="outline"><Link to="/students">Manual registration</Link></Button>} />
    <div className="glass mb-5 flex items-center justify-between rounded-2xl p-5"><div><Label htmlFor="registration-open">Student registration {settings?.registration_open ? "is open" : "is closed"}</Label><p className="mt-1 text-xs text-muted-foreground">When open, the home page shows a registration link. Manual entry remains available.</p></div><Switch id="registration-open" checked={settings?.registration_open ?? false} disabled={!me?.isAdmin} onCheckedChange={async (value) => { const { error } = await supabase.from("school_settings").update({ registration_open: value }).eq("id", 1); if (error) toast.error(error.message); else { qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["registration-open"] }); } }} /></div>
    <div className="glass overflow-x-auto rounded-2xl"><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-muted-foreground"><tr>{["Student", "Grade", "Contact", "Status", "Actions"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>
      {q.isLoading && <tr><td colSpan={5} className="p-6">Loading applications…</td></tr>}
      {q.isError && <tr><td colSpan={5} className="p-6">Could not load applications.</td></tr>}
      {q.data?.map((r) => <tr key={r.id} className="border-t border-glass-border"><td className="px-4 py-3"><p className="font-semibold">{r.full_name}</p><p className="text-xs text-muted-foreground">{r.gender === "M" ? "Male" : "Female"} · {r.date_of_birth || "No birth date"}<br />{r.previous_school || ""}</p></td><td className="px-4 py-3">Grade {r.grade}<br /><span className="text-xs">{r.academic_year}</span></td><td className="px-4 py-3">{r.phone || "—"}<br />{r.guardian_name}</td><td className="px-4 py-3 capitalize">{r.status}</td><td className="px-4 py-3">{r.status === "pending" && <div className="flex gap-2"><Button size="sm" onClick={() => { setAccepting(r.id); setCode(""); }}>Accept</Button><Button size="sm" variant="outline" onClick={async () => { if (!confirm(`Reject ${r.full_name}'s application?`)) return; const { error } = await supabase.from("student_registrations").update({ status: "rejected", reviewed_at: new Date().toISOString() }).eq("id", r.id).eq("status", "pending"); if (error) toast.error(error.message); else refresh(); }}>Reject</Button></div>}</td></tr>)}
      {q.data?.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No student applications yet.</td></tr>}
    </tbody></table></div>
    <Dialog open={!!accepting} onOpenChange={(o) => !o && setAccepting(null)}><DialogContent className="glass-strong"><DialogHeader><DialogTitle>Accept student registration</DialogTitle><DialogDescription>Assign their official Student ID and section. Their result password is created automatically.</DialogDescription></DialogHeader><Label htmlFor="accepted-code">Student ID</Label><Input id="accepted-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} /><Label htmlFor="accepted-section">Section</Label><Input id="accepted-section" value={section} onChange={(e) => setSection(e.target.value)} maxLength={4} /><Button disabled={busy || !code.trim() || !section.trim()} onClick={async () => { if (!accepting) return; setBusy(true); const { error } = await supabase.rpc("accept_registration", { _registration: accepting, _code: code, _section: section }); setBusy(false); if (error) toast.error(error.message); else { setAccepting(null); refresh(); toast.success("Student registered. Their password is on the Students page."); } }}>Accept and register</Button></DialogContent></Dialog>
  </div>;
}
