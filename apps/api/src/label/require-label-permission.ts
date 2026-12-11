import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import db from "../database";
import { labelTable } from "../database/schema";
import type { PermissionMap } from "../utils/role-permissions";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";

/**
 * Workspace labels keep the label:* permissions. Managing a project's labels
 * is a project edit, so only roles that can update projects (owner and admin
 * by default) may do it. Reads the label from the raw request: it runs before
 * the validators.
 */
export function requireLabelPermission(action: "update" | "delete") {
  return async (c: Context, next: Next) => {
    const [label] = await db
      .select({ projectId: labelTable.projectId })
      .from(labelTable)
      .where(eq(labelTable.id, c.req.param("id") ?? ""))
      .limit(1);
    const permissions: PermissionMap = label?.projectId
      ? { project: ["update"] }
      : { label: [action] };
    return requireWorkspacePermission(permissions)(c, next);
  };
}
