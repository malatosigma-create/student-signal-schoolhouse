import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { GRADES } from "@/lib/school";
import { Emblem } from "@/components/app/Emblem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
export const Route = createFileRoute("/register")({
  head: () => ({ meta: [
    { title: "Student Registration — Burka Harbu SSS" }, { name: "description", content: "Apply to register at Burka Harbu Special Secondary School." },
    { property: "og:title", content: "Student Registration — Burka Harbu SSS" }, { property: "og:description", content: "Apply to register at the school." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: Registration,
});
function Registration() {
  const q = useQuery({ queryKey: ["registration-open"], queryFn: async () => { const { data, error } = await supabase.rpc("registration_is_open"); if (error) throw error; return data; } });
  const [form, setForm] = useState({ name: "", gender: "M", dob: "", grade: "9", stream: "natural", phone: "", guardian: "", school: "" });
  const [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const field = (key: "name" | "dob" | "phone" | "guardian" | "school", label: string, type = "text", required = false) => <div className="space-y-2"><Label htmlFor={`reg-${key}`}>{label}</Label><Input id={`reg-${key}`} type={type} required={required} maxLength={key === "phone" ? 40 : 120} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></div>;
  return <div className="min-h-screen px-4 py-10"><div className="glass-strong mx-auto max-w-2xl rounded-2xl p-6 sm:p-9">
    <Emblem className="mb-4 h-20 w-20" /><h1 className="text-3xl font-semibold">Student registration</h1>
    <p className="mt-2 text-sm text-muted-foreground">Burka Harbu Special Secondary School · Grades 9–12</p>
    {q.isLoading ? <p className="mt-6">Checking registration…</p> : q.isError ? <p className="mt-6">Registration is temporarily unavailable. Please contact the school office.</p> : sent ? <p className="mt-6 rounded-xl bg-primary/10 p-5">Your application has been received. The school office will review it and give you your Student ID and result password after acceptance.</p> : !q.data ? <p className="mt-6">Student registration is currently closed. You can still contact the school office for manual registration.</p> : <form className="mt-6 space-y-5" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const { error } = await supabase.rpc("submit_registration", { _full_name: form.name, _gender: form.gender, ...(form.dob ? { _date_of_birth: form.dob } : {}), _grade: Number(form.grade), _stream: Number(form.grade) >= 11 ? form.stream : "", _phone: form.phone, _guardian_name: form.guardian, _previous_school: form.school }); if (error) throw error; setSent(true); }
      catch (err) { toast.error((err as { message?: string }).message ?? "Could not send the application"); } finally { setBusy(false); }
    }}><div className="grid gap-4 sm:grid-cols-2">
      {field("name", "Full name (name, father, grandfather)", "text", true)}{field("dob", "Date of birth", "date")}
      <div className="space-y-2"><Label>Sex</Label><Select value={form.gender} onValueChange={(gender) => setForm({ ...form, gender })}><SelectTrigger aria-label="Sex"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="M">Male</SelectItem><SelectItem value="F">Female</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Grade</Label><Select value={form.grade} onValueChange={(grade) => setForm({ ...form, grade })}><SelectTrigger aria-label="Registration grade"><SelectValue /></SelectTrigger><SelectContent>{GRADES.map((g) => <SelectItem key={g} value={String(g)}>Grade {g}</SelectItem>)}</SelectContent></Select></div>
      {Number(form.grade) >= 11 && <div className="space-y-2"><Label>Stream</Label><Select value={form.stream} onValueChange={(stream) => setForm({ ...form, stream })}><SelectTrigger aria-label="Stream"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="natural">Natural Science</SelectItem><SelectItem value="social">Social Science</SelectItem></SelectContent></Select></div>}
      {field("phone", "Contact phone", "tel")}{field("guardian", "Parent / guardian name")}{field("school", "Previous school")}
    </div><p className="text-xs text-muted-foreground">Only school staff can read your application. The school assigns your section, Student ID and password after review.</p><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit registration"}</Button></form>}
    <Button asChild variant="ghost" className="mt-5"><Link to="/">Back to student sign in</Link></Button>
  </div></div>;
}
