import { eq, max, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { columnTable, projectTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  filterAssignableUsers,
  NOT_ASSIGNABLE,
} from "../../utils/assert-assignable-user";
import { grantProjectToRestrictedMember } from "../../project-access/grant-project-to-restricted-member";
import { findProjectKeyConflict, projectKeyTakenMessage } from "../project-key";
import { seedDefaultWorkflowRules } from "../../workflow-rule/default-workflow-rules";

export const DEFAULT_PROJECT_COLUMNS = [
  { name: "To Do", slug: "to-do", position: 0, isFinal: false },
  { name: "In Progress", slug: "in-progress", position: 1, isFinal: false },
  { name: "In Review", slug: "in-review", position: 2, isFinal: false },
  { name: "Done", slug: "done", position: 3, isFinal: true },
] as const;

async function createProject(
  workspaceId: string,
  name: string,
  icon: string,
  slug: string,
  userId: string,
  leadId: string,
) {
  // The lead must belong to the workspace. Access to the new project is
  // granted below, so it cannot be checked against the project yet.
  if (!(await filterAssignableUsers([leadId], workspaceId)).has(leadId)) {
    throw new HTTPException(403, { message: NOT_ASSIGNABLE });
  }

  const created = await db.transaction(async (tx) => {
    // Serialize ordering writes per workspace: without this, two concurrent
    // creates can read the same max(position) and land on the same slot, and a
    // create can interleave with a reorder's renumber. `reorderProjects` takes
    // the same lock with the same key.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(1524, hashtext(${workspaceId}))`,
    );

    const keyConflict = await findProjectKeyConflict(tx, workspaceId, slug);
    if (keyConflict) {
      throw new HTTPException(409, {
        message: projectKeyTakenMessage(slug, keyConflict.name),
      });
    }

    // New projects go to the bottom of the workspace's ordering.
    const [{ maxPosition } = { maxPosition: null }] = await tx
      .select({ maxPosition: max(projectTable.position) })
      .from(projectTable)
      .where(eq(projectTable.workspaceId, workspaceId));

    const [createdProject] = await tx
      .insert(projectTable)
      .values({
        workspaceId,
        name,
        icon,
        slug,
        leadId,
        position: maxPosition === null ? 0 : maxPosition + 1,
      })
      .returning();

    if (createdProject) {
      const columns = await tx
        .insert(columnTable)
        .values(
          DEFAULT_PROJECT_COLUMNS.map((col) => ({
            projectId: createdProject.id,
            name: col.name,
            slug: col.slug,
            position: col.position,
            isFinal: col.isFinal,
          })),
        )
        .returning({ id: columnTable.id, slug: columnTable.slug });
      await seedDefaultWorkflowRules(tx, createdProject.id, columns);

      await grantProjectToRestrictedMember(tx, {
        workspaceId,
        userId,
        projectId: createdProject.id,
      });
      // Leading a project implies being able to open it.
      if (leadId !== userId) {
        await grantProjectToRestrictedMember(tx, {
          workspaceId,
          userId: leadId,
          projectId: createdProject.id,
        });
      }
    }

    return createdProject;
  });

  if (created && leadId !== userId) {
    await publishEvent("project.lead_changed", {
      projectId: created.id,
      workspaceId,
      projectName: created.name,
      userId,
      oldLeadId: null,
      newLeadId: leadId,
    });
  }

  return created;
}

export default createProject;
