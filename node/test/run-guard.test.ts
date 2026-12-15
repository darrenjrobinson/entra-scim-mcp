import { describe, it, expect } from "vitest";
import { decideRun, type RunFlags } from "../scripts/lib/run-guard.js";

const none: RunFlags = {
  rehearse: false,
  confirmed: false,
  dryRun: false,
  staticToken: false,
};

describe("decideRun", () => {
  it("asks for confirmation when nothing is set", () => {
    expect(decideRun(none)).toEqual({ mode: "unconfirmed" });
  });

  it("goes live only when confirmed", () => {
    expect(decideRun({ ...none, confirmed: true })).toEqual({ mode: "live" });
  });

  // The regression this file exists for: --rehearse alone skipped the
  // confirmation and ran against the real tenant with the real credential.
  it("refuses --rehearse when nothing makes the run a rehearsal", () => {
    const decision = decideRun({ ...none, rehearse: true });
    expect(decision.mode).toBe("refused");
    expect(decision).toHaveProperty(
      "reason",
      expect.stringContaining("ENTRA_SCIM_DRY_RUN=1"),
    );
  });

  it("does not let --confirm or ENTRA_SCIM_LIVE turn a bare --rehearse into a live run", () => {
    expect(decideRun({ ...none, rehearse: true, confirmed: true }).mode).toBe("refused");
  });

  it("rehearses against a dry run", () => {
    expect(decideRun({ ...none, rehearse: true, dryRun: true })).toEqual({
      mode: "rehearsal",
    });
  });

  it("rehearses against the mock's static token", () => {
    expect(decideRun({ ...none, rehearse: true, staticToken: true })).toEqual({
      mode: "rehearsal",
    });
  });

  it("refuses a dry run that was not acknowledged with --rehearse", () => {
    const decision = decideRun({ ...none, dryRun: true, confirmed: true });
    expect(decision.mode).toBe("refused");
    expect(decision).toHaveProperty(
      "reason",
      expect.stringContaining("ENTRA_SCIM_DRY_RUN=1"),
    );
  });

  it("refuses a static token that was not acknowledged with --rehearse", () => {
    const decision = decideRun({ ...none, staticToken: true, confirmed: true });
    expect(decision.mode).toBe("refused");
    expect(decision).toHaveProperty(
      "reason",
      expect.stringContaining("ENTRA_SCIM_STATIC_TOKEN"),
    );
  });

  it("never returns live for any combination that includes --rehearse or an offline target", () => {
    for (const rehearse of [true, false])
      for (const confirmed of [true, false])
        for (const dryRun of [true, false])
          for (const staticToken of [true, false]) {
            const flags = { rehearse, confirmed, dryRun, staticToken };
            const live = decideRun(flags).mode === "live";
            expect(live, JSON.stringify(flags)).toBe(
              confirmed && !rehearse && !dryRun && !staticToken,
            );
          }
  });
});
