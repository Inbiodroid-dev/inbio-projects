import type { z } from "../../openapi";
import {
  validateAndParseDate,
  validateDateRange,
} from "../../utils/validate-dates";
import type { bulkCreateTasksBody } from "../schema";
import { validateBulkTaskReferences } from "../validate-bulk-task-references";

type BulkCreateInput = z.output<typeof bulkCreateTasksBody>;

export function prepareBulkTasks(tasks: BulkCreateInput["tasks"]) {
  validateBulkTaskReferences(tasks);

  return tasks.map((task) => {
    const startDate =
      task.startDate === undefined
        ? undefined
        : validateAndParseDate(task.startDate, "startDate");

    const dueDate =
      task.dueDate === undefined
        ? undefined
        : validateAndParseDate(task.dueDate, "dueDate");

    validateDateRange(startDate, dueDate);

    return {
      ...task,
      startDate,
      dueDate,
    };
  });
}
