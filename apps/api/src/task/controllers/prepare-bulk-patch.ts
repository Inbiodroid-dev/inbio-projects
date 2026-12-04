import type { z } from "../../openapi";
import {
  validateAndParseDate,
  validateDateRange,
} from "../../utils/validate-dates";
import type { bulkPatchTasksBody } from "../schema";

type Item = z.output<typeof bulkPatchTasksBody>["tasks"][number];
type Dates = { startDate: Date | null; dueDate: Date | null };

/** Resolve omitted dates against the locked task before validating the final range. */
export function resolveBulkPatchDates(
  changes: Item["changes"],
  current: Dates,
): Dates {
  const resolve = (
    value: string | null | undefined,
    old: Date | null,
    name: string,
  ) =>
    value === undefined
      ? old
      : value === null
        ? null
        : validateAndParseDate(value, name);
  const startDate = resolve(changes.startDate, current.startDate, "startDate");
  const dueDate = resolve(changes.dueDate, current.dueDate, "dueDate");
  validateDateRange(startDate, dueDate);
  return { startDate, dueDate };
}

/** Route authorization must inspect requested changes, including no-ops. */
export function bulkPatchPermissionRequirements(tasks: Item[]) {
  return {
    update: tasks.length > 0,
    assign: tasks.some(({ changes }) => changes.userId !== undefined),
    labels: tasks.some(({ changes }) => changes.labels !== undefined),
  };
}
