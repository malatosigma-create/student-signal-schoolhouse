import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { displayLogin } from "@/lib/login";
import { MIN_PASSWORD_LENGTH, passwordChangeError, passwordStrength } from "@/lib/password";
import { GlassCard } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const STRENGTH_TONE = ["bg-destructive", "bg-destructive", "bg-warning", "bg-primary", "bg-success"] as const;

export function ChangePassword({ email, className }: { email: string; className?: string }) {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const strength = passwordStrength(form.next);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordChangeError(form);
    if (problem) return void setError(problem);
    if (!email) return void setError("Sign in again before changing your password");
    setBusy(true);
    setError(null);
    try {
      const check = await supabase.auth.signInWithPassword({ email, password: form.current });
      if (check.error) return void setError("The current password is incorrect");
      const { error: updateError } = await supabase.auth.updateUser({ password: form.next, current_password: form.current });
      if (updateError) return void setError(updateError.message || "The password could not be changed");
      setForm({ current: "", next: "", confirm: "" });
      toast.success("Password changed. Use the new password next time you sign in.");
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form, label: string, autoComplete: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`password-${key}`} className="text-xs text-muted-foreground">{label}</Label>
      <Input id={`password-${key}`} type={show ? "text" : "password"} autoComplete={autoComplete} value={form[key]} maxLength={100}
        onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setError(null); }} />
    </div>
  );

  return (
    <GlassCard className={cn("max-w-xl p-6", className)}>
      <div className="flex items-start gap-3">
        <KeyRound className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">Change Password</h3>
          <p className="mt-1 text-sm text-muted-foreground">Signed in as <span className="font-mono text-foreground">{displayLogin(email)}</span>. Your new password takes effect immediately.</p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {field("current", "Current Password", "current-password")}
        {field("next", "New Password", "new-password")}
        {form.next && (
          <div aria-live="polite">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= strength.score ? STRENGTH_TONE[strength.score] : "bg-muted")} />)}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Strength: <span className="text-foreground">{strength.label}</span>{strength.hint ? ` — ${strength.hint}` : ""}</p>
          </div>
        )}
        {field("confirm", "Confirm New Password", "new-password")}
        <p className="text-xs text-muted-foreground">At least {MIN_PASSWORD_LENGTH} characters, mixing letters with numbers or symbols.</p>
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Change password</Button>
          <Button type="button" variant="ghost" onClick={() => setShow((s) => !s)}>{show ? <EyeOff /> : <Eye />} {show ? "Hide" : "Show"} passwords</Button>
        </div>
      </form>
    </GlassCard>
  );
}
