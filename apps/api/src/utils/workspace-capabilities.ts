import { and, eq, inArray } from "drizzle-orm";
import db, { schema } from "../database";
import { rolesAllow, type PermissionMap } from "./role-permissions";
import { splitRoles } from "./split-roles";

export const workspaceCapabilities = {
  manageProjects: { project: ["create", "update", "delete"] },
  createProjects: { project: ["create"] },
  updateProjects: { project: ["update"] },
  shareProjects: { project: ["share"] },
  deleteProjects: { project: ["delete"] },
  updateTasks: { task: ["update"] },
  createTasks: { task: ["create"] },
  deleteTasks: { task: ["delete"] },
  assignTasks: { task: ["assign"] },
  createLabels: { label: ["create"] },
  updateLabels: { label: ["update"] },
  deleteLabels: { label: ["delete"] },
  manageWorkspace: { workspace: ["update", "manage_settings"] },
  manageSettings: { workspace: ["manage_settings"] },
  deleteWorkspace: { workspace: ["delete"] },
  inviteUsers: { invitation: ["create"] },
  manageTeam: { member: ["update", "delete"] },
  updateMembers: { member: ["update"] },
  removeMembers: { member: ["delete"] },
} as const satisfies Record<string, PermissionMap>;

export type WorkspaceCapability = keyof typeof workspaceCapabilities;
export type WorkspaceCapabilityMap = Record<WorkspaceCapability, boolean>;

export async function getWorkspaceMemberRole(
  workspaceId: string,
  userId: string,
) {
  const [member] = await db
    .select({ role: schema.workspaceUserTable.role })
    .from(schema.workspaceUserTable)
    .where(
      and(
        eq(schema.workspaceUserTable.workspaceId, workspaceId),
        eq(schema.workspaceUserTable.userId, userId),
      ),
    )
    .limit(1);

  return member?.role ?? null;
}

export async function getWorkspaceCapabilities(
  workspaceId: string,
  role: string,
): Promise<WorkspaceCapabilityMap> {
  const roles = splitRoles(role);
  const stored = roles.length
    ? await db
        .select({
          role: schema.workspaceRoleTable.role,
          permission: schema.workspaceRoleTable.permission,
        })
        .from(schema.workspaceRoleTable)
        .where(
          and(
            eq(schema.workspaceRoleTable.workspaceId, workspaceId),
            inArray(schema.workspaceRoleTable.role, roles),
          ),
        )
    : [];

  const capabilities = Object.fromEntries(
    Object.keys(workspaceCapabilities).map((key) => [key, false]),
  ) as WorkspaceCapabilityMap;

  for (const [name, permissions] of Object.entries(
    workspaceCapabilities,
  ) as Array<[WorkspaceCapability, PermissionMap]>) {
    capabilities[name] = rolesAllow(roles, stored, permissions);
  }

  return capabilities;
}
