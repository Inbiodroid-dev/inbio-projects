import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { projectTable, workspaceUserTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { grantProjectToRestrictedMember } from "../../project-access/grant-project-to-restricted-member";
import { isOwnerRole } from "../../project-access/is-owner-role";
import {
  assertAssignableUser,
  filterAssignableUsers,
  NOT_ASSIGNABLE,
} from "../../utils/assert-assignable-user";

export const LEAD_CHANGE_FORBIDDEN =
  "Only the workspace owner or the project lead can change the lead";

async function updateProjectLead({
  id,
  workspaceId,
  leadId,
  currentUserId,
  canFillMissingLead,
}: {
  id: string;
  workspaceId: string;
  leadId: string;
  currentUserId: string;
  /** Whoever may edit projects can name a lead for one that has none. */
  canFillMissingLead: boolean;
}) {
  const result = await db.transaction(async (tx) => {
    const [project] = await tx
      .select()
      .from(projectTable)
      .where(
        and(eq(projectTable.id, id), eq(projectTable.workspaceId, workspaceId)),
      )
      .for("update");
    if (!project)
      throw new HTTPException(404, { message: "Project not found" });

    const [membership] = await tx
      .select({ role: workspaceUserTable.role })
      .from(workspaceUserTable)
      .where(
        and(
          eq(workspaceUserTable.workspaceId, workspaceId),
          eq(workspaceUserTable.userId, currentUserId),
        ),
      )
      .limit(1);
    const isOwner = isOwnerRole(membership?.role);
    const isLead = project.leadId === currentUserId;
    const fillsMissingLead = project.leadId === null && canFillMissingLead;
    if (!isOwner && !isLead && !fillsMissingLead) {
      throw new HTTPException(403, { message: LEAD_CHANGE_FORBIDDEN });
    }

    if (project.leadId === leadId) return { project, changed: false };

    // A restricted member gains the project first, so the check below holds.
    if (!(await filterAssignableUsers([leadId], workspaceId, tx)).has(leadId)) {
      throw new HTTPException(403, { message: NOT_ASSIGNABLE });
    }
    await grantProjectToRestrictedMember(tx, {
      workspaceId,
      userId: leadId,
      projectId: id,
    });
    await assertAssignableUser(leadId, workspaceId, id, tx);

    const [updated] = await tx
      .update(projectTable)
      .set({ leadId })
      .where(eq(projectTable.id, id))
      .returning();
    if (!updated)
      throw new HTTPException(500, { message: "Failed to update the lead" });
    return { project: updated, changed: true, oldLeadId: project.leadId };
  });

  if (result.changed) {
    await publishEvent("project.lead_changed", {
      projectId: id,
      workspaceId,
      projectName: result.project.name,
      userId: currentUserId,
      oldLeadId: result.oldLeadId ?? null,
      newLeadId: leadId,
    });
  }

  return result.project;
}

export default updateProjectLead;
