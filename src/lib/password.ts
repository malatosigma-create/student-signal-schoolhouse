/** Rules for staff password changes. */
export const MIN_PASSWORD_LENGTH = 8;

export type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string; ok: boolean; hint: string };

const LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"] as const;

export function passwordStrength(password: string): PasswordStrength {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { score: 0, label: LABELS[0], ok: false, hint: `Use at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  const raw = kinds + (password.length >= 12 ? 1 : 0) - 1;
  const score = Math.max(1, Math.min(4, raw)) as 1 | 2 | 3 | 4;
  const ok = kinds >= 2;
  return { score, label: LABELS[score], ok, hint: ok ? "" : "Mix letters with numbers or symbols" };
}

/** Returns the first problem with a password change, or null when it can be submitted. */
export function passwordChangeError(input: { current: string; next: string; confirm: string }): string | null {
  if (!input.current) return "Enter your current password";
  const strength = passwordStrength(input.next);
  if (!strength.ok) return strength.hint;
  if (input.next === input.current) return "The new password must be different from the current one";
  if (input.next !== input.confirm) return "The new passwords do not match";
  return null;
}
