import { HTTPException } from "hono/http-exception";
import type { z } from "../openapi";
import type { bulkCreateTaskItem } from "./schema";

type BulkTaskInput = z.infer<typeof bulkCreateTaskItem>;

/**
 * Validates references within a parsed batch independently of input order.
 * Persisted parents still require database hierarchy and access checks.
 */
export function validateBulkTaskReferences(tasks: BulkTaskInput[]) {
  const tasksByClientId = new Map<string, BulkTaskInput>();

  for (const task of tasks) {
    if (tasksByClientId.has(task.clientId)) {
      throw new HTTPException(400, {
        message: `Duplicate clientId: ${task.clientId}`,
      });
    }

    tasksByClientId.set(task.clientId, task);
  }

  for (const task of tasks) {
    if (!task.parent) {
      continue;
    }

    if (task.isParentTask) {
      throw new HTTPException(400, {
        message: `Task ${task.clientId} cannot be both a parent and a subtask`,
      });
    }

    if ("clientId" in task.parent) {
      const parentClientId = task.parent.clientId;

      if (parentClientId === task.clientId) {
        throw new HTTPException(400, {
          message: `Task ${task.clientId} cannot be its own parent`,
        });
      }

      const parent = tasksByClientId.get(parentClientId);

      if (!parent) {
        throw new HTTPException(400, {
          message: `Parent ${parentClientId} not found in batch`,
        });
      }

      // The existing hierarchy permits one level, which also rules out cycles.
      if (parent.parent) {
        throw new HTTPException(400, {
          message: `Subtask ${parentClientId} cannot be a parent`,
        });
      }
    }
  }

  return tasksByClientId;
}
