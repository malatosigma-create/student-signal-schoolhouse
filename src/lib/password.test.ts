import { describe, expect, it } from "vitest";
import { passwordChangeError, passwordStrength } from "./password";

describe("staff password change rules", () => {
  it("requires at least 8 characters", () => {
    expect(passwordStrength("Ab1!xyz").ok).toBe(false);
    expect(passwordStrength("Ab1!xyzw").ok).toBe(true);
  });
  it("rejects 8 characters of one kind", () => {
    expect(passwordStrength("abcdefgh").ok).toBe(false);
  });
  it("rates a long mixed password as strong", () => {
    expect(passwordStrength("Burka-Harbu-2019!").label).toBe("Strong");
  });
  it("asks for the current password", () => {
    expect(passwordChangeError({ current: "", next: "NewPass123", confirm: "NewPass123" })).toBe("Enter your current password");
  });
  it("reports a mismatch between the new password and its confirmation", () => {
    expect(passwordChangeError({ current: "OldPass123", next: "NewPass123", confirm: "NewPass124" })).toBe("The new passwords do not match");
  });
  it("refuses to reuse the current password", () => {
    expect(passwordChangeError({ current: "SamePass123", next: "SamePass123", confirm: "SamePass123" })).toMatch(/different/);
  });
  it("accepts a valid change", () => {
    expect(passwordChangeError({ current: "OldPass123", next: "NewPass123", confirm: "NewPass123" })).toBeNull();
  });
});
