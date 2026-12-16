import { nextOccurrence, type RecurrenceRule } from "./next-occurrence";

/** The most occurrences one pass creates, however long a task lasts. */
export const MAX_OCCURRENCES_PER_PASS = 50;
const MAX_STEPS = 20_000;

type Options = {
  /** Occurrences up to and including this moment are already handled. */
  after: Date;
  now: Date;
  durationMs: number;
  endsAt?: Date | null;
};

/**
 * The occurrences to create now: those whose start has come and whose end has
 * not. A missed occurrence that already ended is skipped instead of piling up
 * overdue tasks after downtime. The same pass serves the periodic job and the
 * catch-up at startup.
 */
export function dueOccurrences(
  rule: RecurrenceRule,
  { after, now, durationMs, endsAt }: Options,
): Date[] {
  const due: Date[] = [];
  let cursor = after;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const at = nextOccurrence(rule, cursor);
    if (!at || at > now || (endsAt && at > endsAt)) break;
    if (at.getTime() + durationMs > now.getTime()) due.push(at);
    cursor = at;
  }
  return due.slice(-MAX_OCCURRENCES_PER_PASS);
}
