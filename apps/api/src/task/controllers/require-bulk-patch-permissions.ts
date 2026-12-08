import type { Context, Next } from "hono";
import { requireWorkspacePermission } from "../../utils/require-workspace-permission";
import {
  bulkCreateTasksBody,
  bulkCreateSubtasksBody,
  bulkPatchTasksBody,
} from "../schema";

export function requireBulkRequestPermissions(
  kind: "create" | "subtasks" | "patch",
) {
  return async (c: Context, next: Next) => {
    const raw: unknown = await c.req.json().catch(() => null);
    const parsed = (
      kind === "create"
        ? bulkCreateTasksBody
        : kind === "subtasks"
          ? bulkCreateSubtasksBody
          : bulkPatchTasksBody
    ).safeParse(raw);
    if (!parsed.success) return next();
    let assign = false,
      labels = false,
      update = false;
    if (kind === "subtasks") {
      const body = bulkCreateSubtasksBody.parse(parsed.data);
      labels = body.tasks.some((task) => (task.labelIds?.length ?? 0) > 0);
      update = true;
    } else if (kind === "create") {
      const body = bulkCreateTasksBody.parse(parsed.data);
      // Every task is created with an assignee, so task:create is enough.
      labels = body.tasks.some((task) => (task.labelIds?.length ?? 0) > 0);
      update = body.tasks.some(
        (task) =>
          task.parent !== undefined || (task.customFields?.length ?? 0) > 0,
      );
    } else {
      const body = bulkPatchTasksBody.parse(parsed.data);
      assign = body.tasks.some((task) => task.changes.userId !== undefined);
      labels = body.tasks.some((task) => task.changes.labels !== undefined);
    }
    if (assign)
      await requireWorkspacePermission({ task: ["assign"] })(c, async () => {});
    if (labels)
      await requireWorkspacePermission({ label: ["update"] })(
        c,
        async () => {},
      );
    if (update)
      await requireWorkspacePermission({ task: ["update"] })(c, async () => {});
    return next();
  };
}
