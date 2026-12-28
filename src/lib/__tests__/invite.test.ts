import { describe, expect, it } from "vitest";
import { inviteCodeProvided, normalizeInviteCode } from "@/lib/invite";

describe("optional invite code", () => {
  it("treats blank and punctuation-only input as omitted", () => {
    expect(inviteCodeProvided("")).toBe(false);
    expect(inviteCodeProvided("   ")).toBe(false);
    expect(inviteCodeProvided("---")).toBe(false);
  });

  it("treats any normalized characters as a code the form must validate", () => {
    expect(inviteCodeProvided("ab")).toBe(true);
    expect(inviteCodeProvided(" cava-tale ")).toBe(true);
    expect(normalizeInviteCode(" cava-tale ")).toBe("CAVATALE");
  });
});
