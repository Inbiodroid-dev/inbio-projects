import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import bulkCreateTasks from "../../apps/api/src/task/controllers/bulk-create-tasks";
import {
  executeBulkPatchInTransaction,
  prepareBulkPatchTransaction,
} from "../../apps/api/src/task/controllers/bulk-patch-tasks";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const cleanup: { workspaceId: string; userId: string }[] = [];
afterEach(async () => {
  for (const item of cleanup.splice(0)) {
    await db
      .delete(schema.workspaceTable)
      .where(eq(schema.workspaceTable.id, item.workspaceId));
    await db
      .delete(schema.userTable)
      .where(eq(schema.userTable.id, item.userId));
  }
});
async function fixture(count = 2) {
  const { workspace, user } = await createWorkspaceMember();
  cleanup.push({ workspaceId: workspace.id, userId: user.id });
  const { project, columns } = await createProjectFixture({
    workspaceId: workspace.id,
  });
  const rows = await db
    .insert(schema.taskTable)
    .values(
      Array.from({ length: count }, (_, index) => ({
        isParentTask: true,
        projectId: project.id,
        number: index + 1,
        title: `old ${index}`,
        status: "to-do",
        columnId: columns.todo.id,
        position: index + 1,
        userId: user.id,
        startDate: new Date("2026-01-01"),
        dueDate: new Date("2026-01-10"),
      })),
    )
    .returning();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: count })
    .where(eq(schema.projectTable.id, project.id));
  const [label] = await db
    .insert(schema.labelTable)
    .values({ workspaceId: workspace.id, name: "label", color: "red" })
    .returning();
  const [field] = await db
    .insert(schema.customFieldDefinitionTable)
    .values({ projectId: project.id, name: "field", type: "number" })
    .returning();
  return {
    workspace,
    user,
    project,
    columns,
    rows,
    label: label!,
    field: field!,
  };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
function run(
  f: Fixture,
  tasks: Parameters<typeof prepareBulkPatchTransaction>[0]["body"]["tasks"],
  options: { key?: string; dryRun?: boolean } = {},
) {
  return prepareBulkPatchTransaction({
    projectId: f.project.id,
    currentUserId: f.user.id,
    idempotencyKey: options.key ?? randomUUID(),
    body: { tasks, dryRun: options.dryRun },
  });
}
it("updates 150 heterogeneous tasks in input order and preserves omitted values", async () => {
  const f = await fixture(150);
  const input = [...f.rows].reverse().map((task, i) => ({
    taskId: task.id,
    changes:
      i === 0
        ? {
            title: "changed",
            description: "new",
            status: "done",
            priority: "urgent" as const,
            startDate: null,
            dueDate: null,
            labels: { add: [f.label.id] },
            customFields: [{ fieldId: f.field.id, value: "42" }],
          }
        : i === 1
          ? { title: task.title }
          : { priority: "high" as const },
  }));
  const outcome = await run(f, input);
  expect(outcome.result.updatedCount).toBe(149);
  expect(outcome.result.tasks.map((task) => task.taskId)).toEqual(
    input.map((item) => item.taskId),
  );
  expect(outcome.events?.tasks).toHaveLength(149);
  const rows = await db
    .select()
    .from(schema.taskTable)
    .where(
      inArray(
        schema.taskTable.id,
        f.rows.map((r) => r.id),
      ),
    );
  const first = rows.find((r) => r.id === input[0]!.taskId)!;
  expect(first).toMatchObject({
    title: "changed",
    description: "new",
    status: "done",
    columnId: f.columns.done.id,
    position: 1,
    priority: "urgent",
    userId: f.user.id,
    startDate: null,
    dueDate: null,
  });
  expect(rows.find((r) => r.id === input[1]!.taskId)?.userId).toBe(f.user.id);
  expect(
    await db
      .select()
      .from(schema.customFieldValueTable)
      .where(eq(schema.customFieldValueTable.taskId, first.id)),
  ).toHaveLength(1);
  expect(
    await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, first.id)),
  ).toHaveLength(1);
  expect(
    await db
      .select()
      .from(schema.activityTable)
      .where(eq(schema.activityTable.taskId, first.id)),
  ).toHaveLength(1);
});
it("dry run validates and predicts without writing or consuming a key", async () => {
  const f = await fixture();
  const tasks = [
    {
      taskId: f.rows[0]!.id,
      changes: {
        status: "done",
        title: "changed",
        labels: { add: [f.label.id] },
      },
    },
  ];
  const dry = await run(f, tasks, { key: "dry", dryRun: true });
  expect(dry).toMatchObject({
    result: { dryRun: true, updatedCount: 1 },
    events: null,
  });
  expect(
    (
      await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, tasks[0]!.taskId))
    )[0]!.title,
  ).toBe("old 0");
  expect(
    await db
      .select()
      .from(schema.bulkIdempotencyTable)
      .where(eq(schema.bulkIdempotencyTable.projectId, f.project.id)),
  ).toHaveLength(0);
  const actual = await run(f, tasks, { key: "dry" });
  expect(actual.result.tasks).toEqual(dry.result.tasks);
  expect(actual.events?.tasks).toHaveLength(1);
});
it("replays once, rejects conflicting payloads, and retries after validation failure", async () => {
  const f = await fixture();
  const tasks = [{ taskId: f.rows[0]!.id, changes: { title: "new" } }];
  const [a, b] = await Promise.all([
    run(f, tasks, { key: "same" }),
    run(f, tasks, { key: "same" }),
  ]);
  expect(a.result).toEqual(b.result);
  expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
  expect([a.events, b.events].filter(Boolean)).toHaveLength(1);
  await expect(
    run(f, [{ taskId: f.rows[0]!.id, changes: { title: "different" } }], {
      key: "same",
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    run(f, [{ taskId: "missing", changes: { title: "bad" } }], {
      key: "retry",
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect((await run(f, tasks, { key: "retry" })).result.updatedCount).toBe(0);
});
it("rejects invalid resources and final date ranges without partial writes", async () => {
  const f = await fixture();
  const invalid = [
    { status: "missing" },
    { userId: "missing" },
    { labels: { add: ["missing"] } },
    { customFields: [{ fieldId: f.field.id, value: "not a number" }] },
    { startDate: "2026-02-01" },
  ];
  for (const changes of invalid) {
    await expect(
      run(f, [
        { taskId: f.rows[0]!.id, changes: { title: "must rollback" } },
        { taskId: f.rows[1]!.id, changes },
      ]),
    ).rejects.toBeDefined();
    const [row] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, f.rows[0]!.id));
    expect(row!.title).toBe("old 0");
  }
  expect(
    await db
      .select()
      .from(schema.bulkIdempotencyTable)
      .where(eq(schema.bulkIdempotencyTable.projectId, f.project.id)),
  ).toHaveLength(0);
});
it("allocates distinct destination positions concurrently with bulk creation", async () => {
  const f = await fixture(10);
  const tasks = f.rows.map((row) => ({
    taskId: row.id,
    changes: { status: "done" },
  }));
  await Promise.all([
    run(f, tasks),
    bulkCreateTasks({
      projectId: f.project.id,
      currentUserId: f.user.id,
      idempotencyKey: randomUUID(),
      body: {
        tasks: Array.from({ length: 10 }, (_, i) => ({
          clientId: `c${i}`,
          title: `created ${i}`,
          description: "",
          status: "done",
          priority: "low" as const,
          userId: f.user.id,
          isParentTask: true,
        })),
      },
    }),
  ]);
  const rows = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.columnId, f.columns.done.id));
  expect(rows).toHaveLength(20);
  expect(new Set(rows.map((r) => r.position)).size).toBe(20);
});
it("measures 100, 250 and 500 task batches", async () => {
  const f = await fixture(500);
  for (const count of [100, 250, 500]) {
    const start = performance.now();
    const outcome = await run(
      f,
      f.rows.slice(0, count).map((row) => ({
        taskId: row.id,
        changes: { title: `batch ${count} ${row.id}` },
      })),
    );
    expect(outcome.result.updatedCount).toBe(count);
    console.info(
      `bulk patch ${count}: ${(performance.now() - start).toFixed(1)} ms`,
    );
  }
});
it("rolls back earlier writes and the key when a later persistence stage fails", async () => {
  const f = await fixture();
  const taskId = f.rows[0]!.id;
  await expect(
    db.transaction(async (tx) => {
      await tx.execute(
        sql`CREATE FUNCTION pg_temp.ik4_fail_field() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected failure'; END $$`,
      );
      await tx.execute(
        sql`CREATE TRIGGER ik4_fail_field BEFORE INSERT ON custom_field_value FOR EACH ROW EXECUTE FUNCTION pg_temp.ik4_fail_field()`,
      );
      await executeBulkPatchInTransaction(tx, {
        projectId: f.project.id,
        currentUserId: f.user.id,
        idempotencyKey: "late-failure",
        body: {
          tasks: [
            {
              taskId,
              changes: {
                title: "changed",
                status: "done",
                labels: { add: [f.label.id] },
                customFields: [{ fieldId: f.field.id, value: "3" }],
              },
            },
          ],
        },
      });
    }),
  ).rejects.toThrow();
  const [task] = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.id, taskId));
  expect(task).toMatchObject({ title: "old 0", status: "to-do", position: 1 });
  expect(
    await db
      .select()
      .from(schema.activityTable)
      .where(eq(schema.activityTable.taskId, taskId)),
  ).toHaveLength(0);
  expect(
    await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, taskId)),
  ).toHaveLength(0);
  expect(
    await db
      .select()
      .from(schema.bulkIdempotencyTable)
      .where(eq(schema.bulkIdempotencyTable.projectId, f.project.id)),
  ).toHaveLength(0);
  expect(
    (
      await run(f, [{ taskId, changes: { title: "retry" } }], {
        key: "late-failure",
      })
    ).result.updatedCount,
  ).toBe(1);
});
it("clears reminders on changed due dates and removes only present labels", async () => {
  const f = await fixture();
  const taskId = f.rows[0]!.id;
  await db
    .insert(schema.taskReminderSentTable)
    .values({ taskId, reminderType: "due" });
  await db.insert(schema.labelTable).values({
    taskId,
    workspaceId: f.workspace.id,
    name: f.label.name,
    color: f.label.color,
  });
  const first = await run(f, [
    { taskId, changes: { dueDate: null, labels: { remove: [f.label.id] } } },
  ]);
  expect(first.events?.tasks[0]?.removed).toHaveLength(1);
  expect(
    await db
      .select()
      .from(schema.taskReminderSentTable)
      .where(eq(schema.taskReminderSentTable.taskId, taskId)),
  ).toHaveLength(0);
  expect(
    await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, taskId)),
  ).toHaveLength(0);
  expect(
    (
      await run(f, [
        {
          taskId,
          changes: { dueDate: null, labels: { remove: [f.label.id] } },
        },
      ])
    ).result.updatedCount,
  ).toBe(0);
});
it("rejects tasks from another project and dry-run validation errors", async () => {
  const f = await fixture();
  const other = await fixture();
  await expect(
    run(f, [{ taskId: other.rows[0]!.id, changes: { title: "bad" } }]),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    run(
      f,
      [
        {
          taskId: f.rows[0]!.id,
          changes: { labels: { add: [other.label.id] } },
        },
      ],
      { dryRun: true },
    ),
  ).rejects.toMatchObject({ status: 400 });
  expect(
    await db
      .select()
      .from(schema.bulkIdempotencyTable)
      .where(eq(schema.bulkIdempotencyTable.projectId, f.project.id)),
  ).toHaveLength(0);
});
it("checks position repair in dry run without writing, then repairs on execution", async () => {
  const f = await fixture();
  await db
    .update(schema.taskTable)
    .set({
      status: "done",
      columnId: f.columns.done.id,
      position: 2_147_483_646,
    })
    .where(eq(schema.taskTable.id, f.rows[1]!.id));
  const tasks = [{ taskId: f.rows[0]!.id, changes: { status: "done" } }];
  await run(f, tasks, { dryRun: true });
  let rows = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.columnId, f.columns.done.id));
  expect(rows[0]!.position).toBe(2_147_483_646);
  await run(f, tasks);
  rows = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.columnId, f.columns.done.id));
  expect(rows.map((row) => row.position).sort()).toEqual([1, 2]);
});
it("serializes different update batches targeting the same column", async () => {
  const f = await fixture(20);
  await Promise.all([
    run(
      f,
      f.rows
        .slice(0, 10)
        .map((row) => ({ taskId: row.id, changes: { status: "done" } })),
    ),
    run(
      f,
      f.rows
        .slice(10)
        .map((row) => ({ taskId: row.id, changes: { status: "done" } })),
    ),
  ]);
  const rows = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.columnId, f.columns.done.id));
  expect(rows).toHaveLength(20);
  expect(new Set(rows.map((row) => row.position)).size).toBe(20);
});
it("assigns an eligible workspace member and captures before and after values", async () => {
  const f = await fixture();
  const other = await createWorkspaceMember();
  cleanup.push({ workspaceId: other.workspace.id, userId: other.user.id });
  await db.insert(schema.workspaceUserTable).values({
    workspaceId: f.workspace.id,
    userId: other.user.id,
    role: "member",
    joinedAt: new Date(),
  });
  const taskId = f.rows[0]!.id;
  const outcome = await run(f, [
    { taskId, changes: { userId: other.user.id, priority: "urgent" } },
  ]);
  expect(outcome.events?.tasks[0]).toMatchObject({
    before: { userId: f.user.id },
    after: { userId: other.user.id, priority: "urgent" },
  });
  const [updated] = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.id, taskId));
  expect(updated?.userId).toBe(other.user.id);
});
