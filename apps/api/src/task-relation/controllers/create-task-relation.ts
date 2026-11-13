import { and, eq, inArray, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  projectTable,
  taskRelationTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { assertProjectAccess } from "../../project-access/assert-project-access";

const HIERARCHY_PREFIX = "subtask_hierarchy: ";

function findSubtaskHierarchyMessage(error: unknown): string | null {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e.message.includes(HIERARCHY_PREFIX)) {
      return e.message.slice(
        e.message.indexOf(HIERARCHY_PREFIX) + HIERARCHY_PREFIX.length,
      );
    }
  }
  return null;
}

async function createTaskRelation({
  sourceTaskId,
  targetTaskId,
  relationType,
  userId,
  workspaceId,
}: {
  sourceTaskId: string;
  targetTaskId: string;
  relationType: string;
  userId: string;
  workspaceId: string;
}) {
  if (sourceTaskId === targetTaskId) {
    throw new HTTPException(400, {
      message: "Cannot create a relation between a task and itself",
    });
  }

  const { relation, sourceTask } = await db.transaction(async (tx) => {
    // Serialize relation creation with project moves before validating either
    // workspace. A move must see this relation or this request must see the move.
    await tx
      .select({ id: projectTable.id })
      .from(projectTable)
      .where(
        inArray(
          projectTable.id,
          tx
            .select({ projectId: taskTable.projectId })
            .from(taskTable)
            .where(inArray(taskTable.id, [sourceTaskId, targetTaskId])),
        ),
      )
      .orderBy(projectTable.id)
      .for("share");
    // Lock both tasks (ordered by id) so concurrent relation writes that could
    // form a chain or give a task two parents are validated one at a time.
    await tx
      .select({ id: taskTable.id })
      .from(taskTable)
      .where(inArray(taskTable.id, [sourceTaskId, targetTaskId]))
      .orderBy(taskTable.id)
      .for("update");
    const [sourceTask] = await tx
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        workspaceId: projectTable.workspaceId,
      })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .where(
        and(
          eq(taskTable.id, sourceTaskId),
          eq(projectTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!sourceTask) {
      throw new HTTPException(404, { message: "Source task not found" });
    }

    const [targetTask] = await tx
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        workspaceId: projectTable.workspaceId,
        isParentTask: taskTable.isParentTask,
      })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .where(
        and(
          eq(taskTable.id, targetTaskId),
          eq(projectTable.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!targetTask) {
      throw new HTTPException(404, { message: "Target task not found" });
    }

    await assertProjectAccess(userId, targetTask.projectId);

    if (relationType === "subtask") {
      if (targetTask.isParentTask) {
        throw new HTTPException(400, {
          message:
            "Cannot make a task created as a parent task into a subtask of another task",
        });
      }

      const [targetAlreadyHasParent] = await tx
        .select({ id: taskRelationTable.id })
        .from(taskRelationTable)
        .where(
          and(
            eq(taskRelationTable.relationType, "subtask"),
            eq(taskRelationTable.targetTaskId, targetTaskId),
          ),
        )
        .limit(1);

      if (targetAlreadyHasParent) {
        throw new HTTPException(400, {
          message: "A subtask can only have one parent",
        });
      }

      const [sourceAlreadyHasParent] = await tx
        .select({ id: taskRelationTable.id })
        .from(taskRelationTable)
        .where(
          and(
            eq(taskRelationTable.relationType, "subtask"),
            eq(taskRelationTable.targetTaskId, sourceTaskId),
          ),
        )
        .limit(1);

      if (sourceAlreadyHasParent) {
        throw new HTTPException(400, {
          message: "Cannot make a subtask the parent of another task",
        });
      }

      const [targetAlreadyHasChildren] = await tx
        .select({ id: taskRelationTable.id })
        .from(taskRelationTable)
        .where(
          and(
            eq(taskRelationTable.relationType, "subtask"),
            eq(taskRelationTable.sourceTaskId, targetTaskId),
          ),
        )
        .limit(1);

      if (targetAlreadyHasChildren) {
        throw new HTTPException(400, {
          message: "Cannot make a task with subtasks into a subtask",
        });
      }
    }

    const existing = await tx
      .select({ id: taskRelationTable.id })
      .from(taskRelationTable)
      .where(
        and(
          eq(taskRelationTable.relationType, relationType),
          or(
            and(
              eq(taskRelationTable.sourceTaskId, sourceTaskId),
              eq(taskRelationTable.targetTaskId, targetTaskId),
            ),
            and(
              eq(taskRelationTable.sourceTaskId, targetTaskId),
              eq(taskRelationTable.targetTaskId, sourceTaskId),
            ),
          ),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      throw new HTTPException(409, {
        message: "This relation already exists",
      });
    }

    const [relation] = await tx
      .insert(taskRelationTable)
      .values({
        sourceTaskId,
        targetTaskId,
        relationType,
      })
      .returning()
      .catch((error: unknown) => {
        // The database trigger is the last line of defense for the hierarchy.
        const message = findSubtaskHierarchyMessage(error);
        if (message) throw new HTTPException(400, { message });
        throw error;
      });

    if (!relation) {
      throw new HTTPException(500, {
        message: "Failed to create task relation",
      });
    }

    return { relation, sourceTask };
  });

  await publishEvent("task-relation.created", {
    ...relation,
    taskId: sourceTaskId,
    projectId: sourceTask.projectId,
    userId,
  });

  return relation;
}

export default createTaskRelation;
