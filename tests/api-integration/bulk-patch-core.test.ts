import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { executeBulkPatchInTransaction } from "../../apps/api/src/task/controllers/bulk-patch-tasks";
import { bulkPatchResponseSchema } from "../../apps/api/src/task/response";

it("persists heterogeneous changes in one transaction and rolls them back", async () => {
  const suffix = randomUUID();
  const userId = `patch-user-${suffix}`;
  const workspaceId = `patch-workspace-${suffix}`;
  const projectId = `patch-project-${suffix}`;
  const todo = `patch-todo-${suffix}`;
  const done = `patch-done-${suffix}`;
  const ids = [`patch-task-a-${suffix}`, `patch-task-b-${suffix}`];
  const labelId = `patch-label-${suffix}`;
  const fieldId = `patch-field-${suffix}`;
  const rollback = new Error("rollback fixture");
  await expect(
    db.transaction(async (tx) => {
      await tx.insert(schema.userTable).values({
        id: userId,
        email: `${suffix}@example.com`,
        name: "User",
        emailVerified: true,
      });
      await tx.insert(schema.workspaceTable).values({
        id: workspaceId,
        name: "Workspace",
        slug: workspaceId,
        createdAt: new Date(),
      });
      await tx
        .insert(schema.workspaceUserTable)
        .values({ workspaceId, userId, role: "member", joinedAt: new Date() });
      await tx.insert(schema.projectTable).values({
        id: projectId,
        workspaceId,
        name: "Project",
        slug: projectId,
        icon: "Folder",
      });
      await tx.insert(schema.columnTable).values([
        { id: todo, projectId, name: "Todo", slug: "to-do", position: 0 },
        { id: done, projectId, name: "Done", slug: "done", position: 1 },
      ]);
      await tx.insert(schema.taskTable).values(
        ids.map((id, index) => ({
          id,
          projectId,
          title: `old ${index}`,
          number: index + 1,
          status: "to-do",
          columnId: todo,
          position: index + 1,
          userId,
          dueDate: new Date("2026-01-10"),
        })),
      );
      await tx
        .insert(schema.labelTable)
        .values({ id: labelId, workspaceId, name: "Label", color: "red" });
      await tx
        .insert(schema.customFieldDefinitionTable)
        .values({ id: fieldId, projectId, name: "Field", type: "number" });
      const result = await executeBulkPatchInTransaction(tx, {
        projectId,
        currentUserId: userId,
        idempotencyKey: suffix,
        body: {
          tasks: [
            {
              taskId: ids[1]!,
              changes: {
                title: "new",
                status: "done",
                userId: null,
                dueDate: null,
                labels: { add: [labelId] },
                customFields: [{ fieldId, value: "42" }],
              },
            },
            { taskId: ids[0]!, changes: { title: "old 0" } },
          ],
        },
      });
      expect(bulkPatchResponseSchema.parse(result.result)).toEqual({
        success: true,
        dryRun: false,
        updatedCount: 1,
        tasks: [
          { taskId: ids[1], changed: true },
          { taskId: ids[0], changed: false },
        ],
      });
      const rows = await tx
        .select()
        .from(schema.taskTable)
        .where(inArray(schema.taskTable.id, ids));
      expect(rows.find((row) => row.id === ids[1])).toMatchObject({
        title: "new",
        status: "done",
        columnId: done,
        position: 1,
        userId: null,
        dueDate: null,
      });
      expect(
        await tx
          .select()
          .from(schema.customFieldValueTable)
          .where(eq(schema.customFieldValueTable.taskId, ids[1]!)),
      ).toHaveLength(1);
      expect(
        await tx
          .select()
          .from(schema.labelTable)
          .where(eq(schema.labelTable.taskId, ids[1]!)),
      ).toHaveLength(1);
      expect(
        await tx
          .select()
          .from(schema.activityTable)
          .where(eq(schema.activityTable.taskId, ids[1]!)),
      ).toHaveLength(1);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(
    await db
      .select()
      .from(schema.projectTable)
      .where(eq(schema.projectTable.id, projectId)),
  ).toHaveLength(0);
});
