/**
 * Decide whether a billed live script may run, and in which mode.
 *
 * Shared by live-smoke.ts and probe-member-removal.ts. It does no I/O so it can
 * be unit-tested: a test that spawned those scripts to check the guard would
 * itself go live, against whatever .env is on the machine, the day the guard
 * regressed.
 */

export interface RunFlags {
  /** `--rehearse` (or its alias `--allow-dry-run`) was passed. */
  rehearse: boolean;
  /** `--confirm` was passed, or ENTRA_SCIM_LIVE=1 is set. */
  confirmed: boolean;
  /** ENTRA_SCIM_DRY_RUN=1: nothing is sent and no token is acquired. */
  dryRun: boolean;
  /**
   * ENTRA_SCIM_STATIC_TOKEN is set. auth.ts only accepts one alongside a
   * local mock base URL, so it means the run cannot reach a real tenant.
   */
  staticToken: boolean;
}

export type RunDecision =
  | { mode: "live" }
  | { mode: "rehearsal" }
  | { mode: "unconfirmed" }
  | { mode: "refused"; reason: string };

export function decideRun(flags: RunFlags): RunDecision {
  const offline = flags.dryRun || flags.staticToken;

  // A rehearsal proves the script's own logic and nothing about the live API,
  // so it must never be mistaken for a real pass.
  if (offline && !flags.rehearse) {
    const what = flags.dryRun ? "ENTRA_SCIM_DRY_RUN=1" : "ENTRA_SCIM_STATIC_TOKEN";
    return {
      mode: "refused",
      reason:
        `${what} is set, so this run would prove nothing about the live API.\n` +
        `Pass --rehearse to acknowledge that, or unset it for a real run.`,
    };
  }

  // --rehearse acknowledges an offline target; it does not create one. On its
  // own it used to skip the confirmation below and run against the real tenant
  // with the real credential. It never stands in for --confirm.
  if (flags.rehearse && !offline) {
    return {
      mode: "refused",
      reason:
        `--rehearse was passed but nothing makes this a rehearsal, so it would be a real, billed run.\n` +
        `Set ENTRA_SCIM_DRY_RUN=1 (no network), or aim at the local mock with ENTRA_SCIM_BASE_URL\n` +
        `and ENTRA_SCIM_STATIC_TOKEN. For a live run, drop --rehearse and pass --confirm.`,
    };
  }

  if (flags.rehearse) return { mode: "rehearsal" };
  return flags.confirmed ? { mode: "live" } : { mode: "unconfirmed" };
}
