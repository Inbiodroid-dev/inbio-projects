import { and, eq, lte, notInArray, sql } from "drizzle-orm";
import db from "../database";
import { taskRecurrenceTable } from "../database/schema";
import { dueOccurrences } from "./due-occurrences";
import { generateOccurrence } from "./generate-occurrence";
import { nextOccurrence } from "./next-occurrence";
import { RecurrenceParentGone } from "./resolve-template";
import { toRule } from "./to-rule";

const MAX_RECURRENCES_PER_RUN = 200;

/**
 * Creates the tasks that recurrences owe by now. Safe to run from every API
 * instance at once, and at startup: a row lock (skipping rows another
 * instance holds) keeps two instances off the same recurrence, and the unique
 * (recurrence, occurrence) pair keeps a retry from creating a task twice. The
 * cursor, `nextRunAt`, only moves after a recurrence was processed, so a crash
 * or downtime leaves the missed occurrences to the next run, which creates the
 * ones that have not ended yet.
 */
export async function generateDueRecurrences(
  now = new Date(),
): Promise<{ degraded: boolean }> {
  let degraded = false;
  // A recurrence that failed is not retried in this run, only in the next.
  const attempted: string[] = [];
  for (let handled = 0; handled < MAX_RECURRENCES_PER_RUN; handled += 1) {
    const found = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(taskRecurrenceTable)
        .where(
          and(
            eq(taskRecurrenceTable.enabled, true),
            lte(taskRecurrenceTable.nextRunAt, now),
            attempted.length
              ? notInArray(taskRecurrenceTable.id, attempted)
              : undefined,
          ),
        )
        .orderBy(taskRecurrenceTable.nextRunAt)
        .limit(1)
        // "no key update", not "update": the tasks this creates reference the row
        // through a foreign key, and a plain update lock would block that check.
        .for("no key update", { skipLocked: true });
      if (!row) return false;
      attempted.push(row.id);

      const rule = toRule(row);
      const due = dueOccurrences(rule, {
        after: new Date(row.nextRunAt.getTime() - 1),
        now,
        durationMs: row.durationMinutes * 60_000,
        endsAt: row.endsAt,
      });
      let created = 0;
      let failed = false;
      let parentGone = false;
      for (const occurrence of due) {
        try {
          const result = await generateOccurrence(
            row,
            occurrence,
            row.occurrencesCreated + created + 1,
          );
          if (result === "created") created += 1;
        } catch (error) {
          if (error instanceof RecurrenceParentGone) {
            // Nothing to hang the tasks from: pause it instead of failing every minute.
            parentGone = true;
            console.warn("Recurrence paused: its parent task is gone", {
              recurrenceId: row.id,
            });
            break;
          }
          failed = true;
          console.error("Failed to generate a recurring task", {
            recurrenceId: row.id,
            occurrence: occurrence.toISOString(),
            error,
          });
          break;
        }
      }
      degraded ||= failed;

      const upcoming = nextOccurrence(rule, now);
      const finished =
        !failed &&
        (!upcoming || (row.endsAt !== null && upcoming > row.endsAt));
      await tx
        .update(taskRecurrenceTable)
        .set({
          // A failed occurrence keeps the cursor where it is, so the next run retries it.
          nextRunAt: failed ? row.nextRunAt : (upcoming ?? row.nextRunAt),
          lastRunAt: now,
          occurrencesCreated: sql`${taskRecurrenceTable.occurrencesCreated} + ${created}`,
          enabled: !finished && !parentGone,
        })
        .where(eq(taskRecurrenceTable.id, row.id));
      return true;
    });
    if (!found) break;
  }
  return { degraded };
}
