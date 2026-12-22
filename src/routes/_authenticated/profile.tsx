import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarClock, Lock, LogOut, MonitorSmartphone, Pencil, Save, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useStaff, type StaffInfo } from "@/hooks/use-staff";
import { displayLogin } from "@/lib/login";
import { subjectsQuery } from "@/lib/queries";
import { myTeachingQuery } from "@/lib/teacher-workflow";
import { ChangePassword } from "@/components/app/ChangePassword";
import { GlassCard, PageHeader } from "@/components/app/PageHeader";
import { useSessionActions } from "@/components/app/session-actions";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My account — Burka Harbu SSS" },
      { name: "description", content: "Your name, role, classes, sign-in activity and password." },
      { property: "og:title", content: "My account — Burka Harbu SSS" },
      { property: "og:description", content: "Your name, role, classes, sign-in activity and password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const ACCESS: Record<"admin" | "registrar" | "teacher", string[]> = {
  admin: ["Manage students, teachers and staff access", "Publish class results", "Issue transcripts, rosters and report cards", "Change school details and subjects"],
  registrar: ["Manage student records", "Issue transcripts, rosters and report cards", "View school details and backups"],
  teacher: ["Enter marks for assigned subjects", "Homeroom teachers review and forward class results", "View analytics for own classes"],
};

function when(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function ProfilePage() {
  const { data: me } = useStaff();
  if (!me) return null;
  const role = me.isAdmin ? "admin" : me.teacherOnly ? "teacher" : "registrar";
  return (
    <div>
      <PageHeader title="My account" description="Your identity, access, sign-in activity and password." />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Identity me={me} role={role} />
          {me.isTeacher && <MyClasses />}
          <GlassCard className="p-6">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h3 className="text-lg font-semibold">What you can do</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
              {ACCESS[role].map((line) => <li key={line} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{line}</li>)}
            </ul>
          </GlassCard>
        </div>
        <div className="space-y-6">
          <Session />
          <ChangePassword email={me.email} className="max-w-none" />
        </div>
      </div>
    </div>
  );
}

function Identity({ me, role }: { me: StaffInfo; role: "admin" | "registrar" | "teacher" }) {
  const qc = useQueryClient();
  const roleLabel = role === "admin" ? "School administrator" : role === "teacher" ? "Teacher" : "Registrar";
  const name = me.fullName || roleLabel;
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join("").toUpperCase();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(me.fullName);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(me.fullName), [me.fullName]);

  async function save() {
    const next = draft.trim().replace(/\s+/g, " ").slice(0, 100);
    if (next.length < 2) return void toast.error("Enter your full name");
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: next }).eq("id", me.userId);
    setBusy(false);
    if (error) return void toast.error("Your name could not be saved");
    await qc.invalidateQueries({ queryKey: ["staff-me"] });
    setEditing(false);
    toast.success("Name updated");
  }

  return (
    <GlassCard className="p-6">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-full border text-xl font-semibold", me.teacherOnly ? "border-gold/30 bg-gold/10 text-gold" : "border-primary/30 bg-primary/10 text-primary")}>{initials}</span>
        <div className="min-w-0">
          {editing ? (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <Input aria-label="Full name" value={draft} maxLength={100} autoFocus onChange={(e) => setDraft(e.target.value)} className="min-w-0 flex-1" />
              <Button type="submit" size="sm" disabled={busy}><Save /> Save</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(me.fullName); setEditing(false); }}><X /> Cancel</Button>
            </form>
          ) : (
            <h2 className="break-words text-2xl font-semibold leading-tight">{name}</h2>
          )}
          <p className={cn("mt-1 text-sm font-medium", me.teacherOnly ? "text-gold" : "text-primary")}>{roleLabel}</p>
        </div>
      </div>
      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Username</dt><dd className="mt-0.5 break-all font-mono">{displayLogin(me.email)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Roles</dt><dd className="mt-0.5 capitalize">{me.roles.join(", ") || "—"}</dd></div>
      </dl>
      {me.teacherOnly ? (
        <p className="mt-4 text-xs text-muted-foreground">Your name comes from the teacher record. Ask the school admin to correct it.</p>
      ) : !editing && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setEditing(true)}><Pencil /> Edit name</Button>
      )}
    </GlassCard>
  );
}

function MyClasses() {
  const { data: classes = [], isLoading } = useQuery(myTeachingQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? "Subject";
  return (
    <GlassCard className="p-6">
      <h3 className="text-lg font-semibold">My classes</h3>
      {isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p> : classes.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No classes are assigned to you yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {classes.map((c) => (
            <li key={c.id} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Grade {c.grade}{c.section}</span>
                {c.is_homeroom && <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-medium text-gold">Homeroom</span>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {c.teacher_subjects.length ? c.teacher_subjects.map((t) => subjectName(t.subject_id)).join(", ") : "No subjects assigned"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

function Session() {
  const { lock, signOut } = useSessionActions();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: account } = useQuery({
    queryKey: ["account-activity"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return { lastSignIn: data.user?.last_sign_in_at ?? null, created: data.user?.created_at ?? null };
    },
  });
  async function signOutEverywhere() {
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) return void toast.error("Could not sign out of the other devices");
    qc.clear();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <GlassCard className="p-6">
      <div className="flex items-center gap-3">
        <CalendarClock className="h-5 w-5 text-primary" />
        <h3 className="text-lg font-semibold">Sign-in and session</h3>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Last sign-in</dt><dd className="mt-0.5">{when(account?.lastSignIn)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Account created</dt><dd className="mt-0.5">{when(account?.created)}</dd></div>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">The screen locks by itself after 10 minutes without activity.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={lock}><Lock /> Lock now</Button>
        <Button variant="outline" onClick={() => void signOut()}><LogOut /> Sign out</Button>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="ghost"><MonitorSmartphone /> Sign out of all devices</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
              <AlertDialogDescription>Every phone and computer signed in with this account, including this one, will need the password again.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => void signOutEverywhere()}>Sign out everywhere</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </GlassCard>
  );
}
