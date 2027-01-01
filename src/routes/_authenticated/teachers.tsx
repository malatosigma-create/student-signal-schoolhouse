import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { FileDown, KeyRound, Loader2, Pencil, Plus, Trash2, UserPlus, UserX, Users, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { studentsQuery, subjectsQuery } from "@/lib/queries";
import { defaultStream, subjectsFor } from "@/lib/school";
import { makeUsername, randomPassword } from "@/lib/login";
import { downloadWorkbook } from "@/lib/excel";
import { createTeacherLogin, removeTeacherLogin, resetTeacherPassword, saveTeacherInformation } from "@/lib/teachers.functions";
import { PageHeader, GlassCard } from "@/components/app/PageHeader";
import { RequireRole } from "@/components/app/RequireRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/teachers")({
  head: () => ({
    meta: [
      { title: "Teachers — Burka Harbu SSS" },
      { name: "description", content: "Teacher logins and class assignments." },
      { property: "og:title", content: "Teachers — Burka Harbu SSS" },
      { property: "og:description", content: "Teacher logins and class assignments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireRole role="admin">
      <TeachersPage />
    </RequireRole>
  ),
});

type TeacherDraft = { id: string | null; name: string; phone: string; email: string; qualification: string; username: string; password: string; createLogin: boolean; classValue: string; homeroom: boolean; subjectIds: string[] };

type Credential = { name: string; username: string; password: string };

const teachersQuery = {
  queryKey: ["teachers"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("teachers")
      .select("*, teacher_classes(id, grade, section, is_homeroom, teacher_subjects(id, subject_id))")
      .order("full_name");
    if (error) throw error;
    return data ?? [];
  },
};

function TeachersPage() {
  const qc = useQueryClient();
  const { data: teachers = [], isLoading } = useQuery(teachersQuery);
  const { data: students = [] } = useQuery(studentsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const create = useServerFn(createTeacherLogin);
  const reset = useServerFn(resetTeacherPassword);
  const removeLogin = useServerFn(removeTeacherLogin);
  const saveInfo = useServerFn(saveTeacherInformation);
  const [editor, setEditor] = useState<TeacherDraft | null>(null);
  const [availableCreds, setAvailableCreds] = useState<Credential[]>([]);
  function remember(rows: Credential[]) {
    setAvailableCreds((previous) => [...new Map([...previous, ...rows].map((r) => [r.username, r])).values()]);
    setCreds(rows);
  }
  async function exportCredentials(rows: Credential[]) {
    if (!rows.length) return;
    try {
      await downloadWorkbook(`teacher-logins-${new Date().toISOString().slice(0, 10)}.xlsx`, [{ name: "Teacher logins", rows: [["Teacher", "Username", "Password"], ...rows.map((c) => [c.name, c.username, c.password])], widths: [32, 24, 20] }]);
    } catch { toast.error("Could not download teacher passwords. Please try again."); }
  }
  function openNew() {
    setEditor({ id: null, name: "", phone: "", email: "", qualification: "", username: "", password: randomPassword(), createLogin: true, classValue: "", homeroom: false, subjectIds: [] });
  }
  const [bulk, setBulk] = useState<{ teacher: string; name: string; subject: string; classes: string[] } | null>(null);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loginFor, setLoginFor] = useState<{ id: string; name: string; username: string; password: string } | null>(null);

  const classes = useMemo(() => {
    const set = new Map<string, { grade: number; section: string }>();
    for (const s of students) if (s.status === "active") set.set(`${s.grade}|${s.section}`, { grade: s.grade, section: s.section });
    return [...set.values()].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  }, [students]);
  const taken = () => new Set(teachers.map((t) => t.username).filter((u): u is string => !!u));
  const refresh = () => qc.invalidateQueries({ queryKey: ["teachers"] });

  async function saveTeacher() {
    if (!editor || busy) return;
    const draft = editor;
    setBusy("editor");
    try {
      const saved = await saveInfo({ data: { id: draft.id, fullName: draft.name, phone: draft.phone, contactEmail: draft.email, qualification: draft.qualification } });
      if (!saved.ok) throw new Error(saved.error);
      setEditor((old) => old ? { ...old, id: saved.id } : old);
      if (draft.createLogin) {
        const c = await doCreate(saved.id, draft.name, draft.username.trim() || makeUsername(draft.name, taken()), draft.password);
        remember([c]);
        setEditor((old) => old ? { ...old, createLogin: false } : old);
      }
      if (draft.classValue) {
        const [grade, section] = draft.classValue.split("|");
        if (!grade || !section) throw new Error("Select a valid class");
        const { data: assignment, error } = await supabase.from("teacher_classes").upsert({ teacher_id: saved.id, grade: Number(grade), section, is_homeroom: draft.homeroom }, { onConflict: "teacher_id,grade,section" }).select("id").single();
        if (error) throw error;
        if (assignment && draft.subjectIds.length) {
          const { error: subjectError } = await supabase.from("teacher_subjects").upsert(draft.subjectIds.map((id) => ({ class_id: assignment.id, subject_id: id })), { onConflict: "class_id,subject_id" });
          if (subjectError) throw subjectError;
        }
      }
      setEditor(null);
      toast.success("Teacher information saved");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(null); refresh(); }
  }

  async function downloadAllPasswords() {
    if (busy || !teachers.length) return;
    const missing = teachers.filter((t) => !t.username || !availableCreds.some((c) => c.username === t.username));
    const resets = missing.filter((t) => t.user_id).length;
    if (missing.length && !confirm(`${resets ? `${resets} existing passwords cannot be recovered and will be replaced. ` : ""}${missing.length - resets} teachers will receive new logins. Download all teacher passwords now?`)) return;
    setBusy("download");
    const done: Credential[] = [];
    try {
      const used = taken();
      for (const t of teachers) {
        const known = availableCreds.find((c) => c.username === t.username);
        if (known) { done.push({ ...known, name: t.full_name }); continue; }
        const password = randomPassword();
        if (t.user_id && t.username) {
          const res = await reset({ data: { teacherId: t.id, password } });
          if (!res.ok) throw new Error(`${t.full_name}: ${res.error}`);
          done.push({ name: t.full_name, username: t.username, password });
        } else done.push(await doCreate(t.id, t.full_name, makeUsername(t.full_name, used), password));
      }
    } catch (e) { toast.error(`Some logins could not be prepared: ${(e as Error).message}`); }
    finally {
      if (done.length) { remember(done); await exportCredentials(done); }
      setBusy(null); refresh();
    }
  }

  async function doCreate(id: string, name: string, username: string, password: string) {
    const res = await create({ data: { teacherId: id, username, password } });
    if (!res.ok) throw new Error(`${name}: ${res.error}`);
    return { name, username, password };
  }

  async function createAll() {
    const todo = teachers.filter((t) => !t.user_id);
    if (!todo.length) return;
    setBusy("all");
    const used = taken();
    const done: Credential[] = [];
    try {
      for (const t of todo) done.push(await doCreate(t.id, t.full_name, makeUsername(t.full_name, used), randomPassword()));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      refresh();
      if (done.length) remember(done);
    }
  }

  async function resetPassword(id: string, name: string, username: string) {
    setBusy(id);
    const password = randomPassword();
    const res = await reset({ data: { teacherId: id, password } });
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    remember([{ name, username, password }]);
  }

  async function revoke(id: string) {
    if (!confirm("Remove this teacher's login? They will no longer be able to sign in.")) return;
    setBusy(id);
    const res = await removeLogin({ data: { teacherId: id } });
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    setAvailableCreds((old) => old.filter((c) => c.username !== teachers.find((t) => t.id === id)?.username));
    refresh();
    toast.success("Login removed");
  }

  async function deleteTeacher(id: string, hasLogin: boolean) {
    if (!confirm("Delete this teacher from the list?")) return;
    if (hasLogin) {
      const res = await removeLogin({ data: { teacherId: id } });
      if (!res.ok) return void toast.error(res.error);
    }
    const { error } = await supabase.from("teachers").delete().eq("id", id);
    if (error) return void toast.error(error.message);
    setAvailableCreds((old) => old.filter((c) => c.username !== teachers.find((t) => t.id === id)?.username));
    refresh();
  }

  async function assign(teacherId: string, value: string) {
    const [g, section] = value.split("|") as [string, string];
    const { error } = await supabase.from("teacher_classes").insert({ teacher_id: teacherId, grade: Number(g), section });
    if (error) return void toast.error(error.code === "23505" ? "Already assigned" : error.message);
    refresh();
  }

  async function unassign(id: string) {
    const { error } = await supabase.from("teacher_classes").delete().eq("id", id);
    if (error) return void toast.error(error.message);
    refresh();
  }

  async function setHomeroom(id: string, checked: boolean) {
    const { error } = await supabase.from("teacher_classes").update({ is_homeroom: checked }).eq("id", id);
    if (error) return void toast.error(error.code === "23505" ? "This class already has a homeroom teacher" : error.message);
    refresh();
  }
  async function setSubject(classId: string, subjectId: string, checked: boolean) {
    const { error } = checked
      ? await supabase.from("teacher_subjects").insert({ class_id: classId, subject_id: subjectId })
      : await supabase.from("teacher_subjects").delete().eq("class_id", classId).eq("subject_id", subjectId);
    if (error) return void toast.error(error.message);
    refresh();
  }

  const withLogin = teachers.filter((t) => t.user_id).length;

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Teachers"
        description="Subject and homeroom assignments"
        actions={
          <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={downloadAllPasswords} disabled={busy !== null || !teachers.length} title="Download all teacher passwords"><FileDown /> Download all passwords</Button>
          <Button onClick={createAll} disabled={busy !== null || withLogin === teachers.length}>
            {busy === "all" ? <Loader2 className="animate-spin" /> : <KeyRound />} Create logins for all ({teachers.length - withLogin})
          </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <GlassCard className="p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Teachers</p><p className="font-display text-3xl font-semibold">{teachers.length}</p></GlassCard>
        <GlassCard className="p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">With login</p><p className="font-display text-3xl font-semibold text-azure">{withLogin}</p></GlassCard>
        <div className="flex items-center justify-end"><Button onClick={openNew}><Plus /> Add teacher</Button></div>
      </div>

      <GlassCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Classes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={5} className="p-10 text-center text-muted-foreground">Loading…</td></tr>}
              {teachers.map((t, i) => (
                <tr key={t.id} className="border-b border-glass-border/60 align-top hover:bg-muted/20">
                  <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-3"><p className="font-medium">{t.full_name}</p>{t.phone && <p className="mt-1 text-xs text-muted-foreground">{t.phone}</p>}{t.contact_email && <p className="mt-1 break-all text-xs text-muted-foreground">{t.contact_email}</p>}{t.qualification && <p className="mt-1 text-xs text-gold">{t.qualification}</p>}</td>
                  <td className="px-4 py-3">
                    {t.username ? <span className="font-mono text-xs text-azure">{t.username}</span> : <span className="text-xs text-muted-foreground">No login</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {t.teacher_classes.map((c) => (
                        <div key={c.id} className="w-full border-b border-border pb-3 mb-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-gold">Grade {c.grade}{c.section}</span>
                            <Button variant="ghost" size="icon" onClick={() => unassign(c.id)} aria-label={`Remove ${c.grade}${c.section}`}><X className="h-3 w-3" /></Button>
                          </div>
                          <label className="flex items-center gap-2 text-xs mb-2"><Checkbox checked={c.is_homeroom} onCheckedChange={(v) => setHomeroom(c.id, v === true)} aria-label={`Homeroom ${t.full_name} ${c.grade}${c.section}`} />Homeroom teacher</label>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {subjectsFor(subjects, c.grade, defaultStream(c.grade, c.section)).map((sub) => <label key={sub.id} className="flex items-center gap-2 text-xs"><Checkbox checked={c.teacher_subjects.some((a) => a.subject_id === sub.id)} onCheckedChange={(v) => setSubject(c.id, sub.id, v === true)} aria-label={`${t.full_name} ${c.grade}${c.section} ${sub.name}`} />{sub.name}</label>)}
                          </div>
                        </div>
                      ))}
                      <Button size="sm" variant="outline" onClick={() => setBulk({ teacher: t.id, name: t.full_name, subject: "", classes: [] })}>Assign subject to multiple classes</Button>
                      <Select value="" onValueChange={(v) => assign(t.id, v)}>
                        <SelectTrigger className="h-7 w-28 text-xs" aria-label={`Assign class to ${t.full_name}`}><SelectValue placeholder="+ Class" /></SelectTrigger>
                        <SelectContent>
                          {classes.map((c) => <SelectItem key={`${c.grade}|${c.section}`} value={`${c.grade}|${c.section}`}>Grade {c.grade}{c.section}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button variant="ghost" size="icon" title={`Edit ${t.full_name}`} aria-label={`Edit ${t.full_name}`} onClick={() => setEditor({ id: t.id, name: t.full_name, phone: t.phone ?? "", email: t.contact_email ?? "", qualification: t.qualification ?? "", username: t.username ?? "", password: randomPassword(), createLogin: false, classValue: "", homeroom: false, subjectIds: [] })}><Pencil /></Button>
                      {t.user_id ? (
                        <>
                          <Button variant="outline" size="sm" disabled={busy === t.id} onClick={() => resetPassword(t.id, t.full_name, t.username ?? "")}>
                            {busy === t.id ? <Loader2 className="animate-spin" /> : <KeyRound />} New password
                          </Button>
                          <Button variant="ghost" size="icon" aria-label="Remove login" onClick={() => revoke(t.id)}><UserX /></Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => setLoginFor({ id: t.id, name: t.full_name, username: makeUsername(t.full_name, taken()), password: randomPassword() })}
                        >
                          <UserPlus /> Create login
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Delete teacher" onClick={() => deleteTeacher(t.id, !!t.user_id)}><Trash2 /></Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!isLoading && teachers.length === 0 && (
                <tr><td colSpan={5} className="p-12 text-center text-muted-foreground"><Users className="mx-auto mb-2 h-6 w-6" />No teachers yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <Dialog open={!!bulk} onOpenChange={(o) => !o && setBulk(null)}><DialogContent className="glass-strong sm:max-w-xl"><DialogHeader><DialogTitle>Assign subject to multiple classes</DialogTitle><DialogDescription>{bulk?.name} — select one subject, then any number of classes.</DialogDescription></DialogHeader>{bulk && <>
        <Select value={bulk.subject} onValueChange={(subject) => setBulk({ ...bulk, subject, classes: [] })}><SelectTrigger aria-label="Multiple-class subject"><SelectValue placeholder="Choose subject" /></SelectTrigger><SelectContent>{subjects.map((sub) => <SelectItem key={sub.id} value={sub.id}>{sub.name}</SelectItem>)}</SelectContent></Select>
        <div className="grid max-h-72 grid-cols-3 gap-3 overflow-auto">{classes.filter((c) => subjectsFor(subjects, c.grade, defaultStream(c.grade, c.section)).some((sub) => sub.id === bulk.subject)).map((c) => { const value = `${c.grade}|${c.section}`; return <label key={value} className="flex items-center gap-2"><Checkbox checked={bulk.classes.includes(value)} onCheckedChange={(v) => setBulk({ ...bulk, classes: v === true ? [...bulk.classes, value] : bulk.classes.filter((x) => x !== value) })} />{c.grade}{c.section}</label>; })}</div>
        <Button disabled={!bulk.subject || !bulk.classes.length || !!busy} onClick={async () => { setBusy("bulk"); try { for (const value of bulk.classes) { const [g, sec] = value.split("|"); if (!g || !sec) continue; const teacher = teachers.find((t) => t.id === bulk.teacher); let id = teacher?.teacher_classes.find((c) => c.grade === Number(g) && c.section === sec)?.id;
          if (!id) { const { data, error } = await supabase.from("teacher_classes").insert({ teacher_id: bulk.teacher, grade: Number(g), section: sec }).select("id").single(); if (error) throw error; id = data.id; }
          const { error } = await supabase.from("teacher_subjects").upsert({ class_id: id, subject_id: bulk.subject }, { onConflict: "class_id,subject_id" }); if (error) throw error;
        } toast.success(`Subject assigned to ${bulk.classes.length} classes`); setBulk(null); } catch (err) { toast.error((err as { message?: string }).message ?? "Could not assign classes"); } finally { setBusy(null); refresh(); } }}>Save assignments</Button>
      </>}</DialogContent></Dialog>

      <Dialog open={!!editor} onOpenChange={(o) => { if (!o && !busy) setEditor(null); }}>
        <DialogContent className="glass-strong max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editor?.id ? "Edit teacher" : "Add teacher"}</DialogTitle><DialogDescription>Teacher information and school responsibilities</DialogDescription></DialogHeader>
          {editor && <form onSubmit={(e) => { e.preventDefault(); void saveTeacher(); }} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-2"><Label htmlFor="teacher-name">Full name</Label><Input id="teacher-name" required maxLength={120} value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} /></div>
              <div className="space-y-2"><Label htmlFor="teacher-phone">Phone</Label><Input id="teacher-phone" type="tel" maxLength={40} value={editor.phone} onChange={(e) => setEditor({ ...editor, phone: e.target.value })} /></div>
              <div className="space-y-2"><Label htmlFor="teacher-email">Contact email</Label><Input id="teacher-email" type="email" value={editor.email} onChange={(e) => setEditor({ ...editor, email: e.target.value })} /></div>
              <div className="sm:col-span-2 space-y-2"><Label htmlFor="teacher-qualification">Qualification / specialization</Label><Input id="teacher-qualification" maxLength={160} value={editor.qualification} onChange={(e) => setEditor({ ...editor, qualification: e.target.value })} /></div>
            </div>
            {(!editor.id || !teachers.find((t) => t.id === editor.id)?.user_id) ? <div className="space-y-3 border-t border-border pt-4">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={editor.createLogin} onCheckedChange={(v) => setEditor({ ...editor, createLogin: v === true })} />Create teacher login</label>
              {editor.createLogin && <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="teacher-username">Username</Label><Input id="teacher-username" placeholder="Automatically generated" value={editor.username} onChange={(e) => setEditor({ ...editor, username: e.target.value.toLowerCase().replace(/\s/g, "") })} /></div><div className="space-y-2"><Label htmlFor="teacher-password">Initial password</Label><Input id="teacher-password" type="password" minLength={8} value={editor.password} onChange={(e) => setEditor({ ...editor, password: e.target.value })} /></div></div>}
            </div> : <p className="text-sm text-muted-foreground">Username: <span className="font-mono text-foreground">{editor.username}</span></p>}
            <div className="space-y-3 border-t border-border pt-4"><Label>Assign a class</Label>
              <Select value={editor.classValue || "none"} onValueChange={(v) => setEditor({ ...editor, classValue: v === "none" ? "" : v, homeroom: false, subjectIds: [] })}><SelectTrigger aria-label="Teacher class"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No new assignment</SelectItem>{classes.map((c) => <SelectItem key={`${c.grade}|${c.section}`} value={`${c.grade}|${c.section}`}>Grade {c.grade} · Section {c.section}</SelectItem>)}</SelectContent></Select>
              {editor.classValue && <><label className="flex items-center gap-2 text-sm"><Checkbox checked={editor.homeroom} onCheckedChange={(v) => setEditor({ ...editor, homeroom: v === true })} />Homeroom teacher</label><div className="grid gap-3 sm:grid-cols-2">{subjectsFor(subjects, Number(editor.classValue.split("|")[0]), defaultStream(Number(editor.classValue.split("|")[0]), editor.classValue.split("|")[1] ?? "")).map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><Checkbox checked={editor.subjectIds.includes(s.id)} onCheckedChange={(v) => setEditor({ ...editor, subjectIds: v === true ? [...editor.subjectIds, s.id] : editor.subjectIds.filter((id) => id !== s.id) })} />{s.name}</label>)}</div></>}
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={!!busy}>Cancel</Button><Button type="submit" disabled={!!busy}>{busy === "editor" && <Loader2 className="animate-spin" />}Save teacher</Button></DialogFooter>
          </form>}
        </DialogContent>
      </Dialog>

      <Dialog open={!!loginFor} onOpenChange={(o) => !o && setLoginFor(null)}>
        <DialogContent className="glass-strong">
          <DialogHeader>
            <DialogTitle>Create login</DialogTitle>
            <DialogDescription>{loginFor?.name} will sign in on the Teacher tab with this username and password.</DialogDescription>
          </DialogHeader>
          {loginFor && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="t-user">Username</Label>
                <Input id="t-user" value={loginFor.username} onChange={(e) => setLoginFor({ ...loginFor, username: e.target.value.toLowerCase().replace(/\s/g, "") })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-pass">Password</Label>
                <Input id="t-pass" value={loginFor.password} onChange={(e) => setLoginFor({ ...loginFor, password: e.target.value })} className="font-mono" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              disabled={busy !== null}
              onClick={async () => {
                if (!loginFor) return;
                setBusy(loginFor.id);
                try {
                  const c = await doCreate(loginFor.id, loginFor.name, loginFor.username.trim(), loginFor.password);
                  setLoginFor(null);
                  remember([c]);
                  refresh();
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy && <Loader2 className="animate-spin" />} Create login
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!creds} onOpenChange={(o) => !o && setCreds(null)}>
        <DialogContent className="glass-strong sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Teacher logins ready</DialogTitle>
            <DialogDescription>Keep this file private. Passwords are available on this page until you leave or reload.</DialogDescription>
          </DialogHeader>
          <div className="max-h-72 overflow-auto rounded-xl border border-glass-border text-sm">
            <table className="w-full">
              <thead className="sticky top-0 bg-muted text-left text-xs"><tr><th className="px-3 py-2">Teacher</th><th className="px-3 py-2">Username</th><th className="px-3 py-2">Password</th></tr></thead>
              <tbody>
                {creds?.map((c) => (
                  <tr key={c.username} className="border-t border-glass-border">
                    <td className="px-3 py-1.5">{c.name}</td>
                    <td className="px-3 py-1.5 font-mono text-azure">{c.username}</td>
                    <td className="px-3 py-1.5 font-mono">{c.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button
              variant="gold"
              onClick={() => creds && exportCredentials(creds)}
            >
              <FileDown /> Download Excel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
