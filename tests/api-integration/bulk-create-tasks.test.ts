import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { eq, sql } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import bulkCreateTasks, {
  prepareBulkCreateTransaction,
} from "../../apps/api/src/task/controllers/bulk-create-tasks";
import * as taskIdPlanner from "../../apps/api/src/task/controllers/plan-bulk-task-ids";
import { bulkCreateDryRunSchema } from "../../apps/api/src/task/response";
import { MAX_TASK_POSITION } from "../../apps/api/src/task/controllers/next-task-position";
import { bulkCreateResultSchema } from "../../apps/api/src/task/response";
import { bulkCreateTasksBody } from "../../apps/api/src/task/schema";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

beforeEach(resetTestDatabase);

async function fixture() {
  const { user, workspace } = await createWorkspaceMember();
  const { project, columns } = await createProjectFixture({
    workspaceId: workspace.id,
  });
  return { user, workspace, project, columns };
}
function items(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    clientId: `c${index}`,
    title: `Task ${index}`,
    description: "",
    status: "to-do",
    priority: "low" as const,
  }));
}
// Every task needs an assignee: the fixture user, unless the task is a subtask.
function withAssignee(
  f: Awaited<ReturnType<typeof fixture>>,
  tasks: unknown[],
) {
  return (tasks as Record<string, unknown>[]).map((task) => {
    const assigned =
      task.parent || task.userId ? task : { ...task, userId: f.user.id };
    return assigned.parent || assigned.isParentTask !== undefined
      ? assigned
      : { ...assigned, isParentTask: true };
  });
}
function run(
  f: Awaited<ReturnType<typeof fixture>>,
  tasks: unknown[],
  dryRun = false,
) {
  return bulkCreateTasks({
    projectId: f.project.id,
    currentUserId: f.user.id,
    body: bulkCreateTasksBody.parse({
      tasks: withAssignee(f, tasks),
      dryRun,
    }),
    idempotencyKey: randomUUID(),
  });
}
async function resources(f: Awaited<ReturnType<typeof fixture>>) {
  const [label] = await db
    .insert(schema.labelTable)
    .values({ name: "root", color: "red", workspaceId: f.workspace.id })
    .returning();
  const [field] = await db
    .insert(schema.customFieldDefinitionTable)
    .values({ projectId: f.project.id, name: "field", type: "text" })
    .returning();
  const [asset] = await db
    .insert(schema.assetTable)
    .values({
      workspaceId: f.workspace.id,
      projectId: f.project.id,
      objectKey: "ik4-asset",
      filename: "asset.png",
      mimeType: "image/png",
      size: 12,
      surface: "draft",
      createdBy: f.user.id,
    })
    .returning();
  return { label, field, asset };
}
async function state(f: Awaited<ReturnType<typeof fixture>>) {
  const project = await db.query.projectTable.findFirst({
    where: eq(schema.projectTable.id, f.project.id),
  });
  return {
    number: project!.lastTaskNumber,
    idempotency: await db.select().from(schema.bulkIdempotencyTable),
    tasks: await db.query.taskTable.findMany(),
    relations: await db.query.taskRelationTable.findMany(),
    labels: await db.query.labelTable.findMany(),
    fields: await db.query.customFieldValueTable.findMany(),
    assets: await db.query.assetTable.findMany(),
  };
}

it("persists 150 ordered tasks, forward and existing parents, labels, fields and draft assets", async () => {
  const f = await fixture();
  const { label, field, asset } = await resources(f);
  const [parent] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "existing",
      status: "to-do",
      columnId: f.columns.todo.id,
      number: 1,
      position: 1,
      userId: f.user.id,
    })
    .returning();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 1 })
    .where(eq(schema.projectTable.id, f.project.id));
  const tasks = items(150).map((task, i) => ({
    ...task,
    ...(i === 0
      ? {
          parent: { clientId: "c149" },
          labelIds: [label.id],
          customFields: [{ fieldId: field.id, value: " hello " }],
          description: `/api/asset/${asset.id}`,
          draftAssetIds: [asset.id],
        }
      : {}),
    ...(i === 1 ? { parent: { taskId: parent.id } } : {}),
  }));
  const outcome = await prepareBulkCreateTransaction({
    projectId: f.project.id,
    currentUserId: f.user.id,
    body: bulkCreateTasksBody.parse({ tasks: withAssignee(f, tasks) }),
    idempotencyKey: randomUUID(),
  });
  expect("result" in outcome).toBe(true);
  if (!("result" in outcome)) throw new Error("Unexpected dry run");
  const result = bulkCreateResultSchema.parse(outcome.result);
  expect(result.tasks.map((t) => t.clientId)).toEqual(
    tasks.map((t) => t.clientId),
  );
  expect(result.tasks.map((t) => t.number)).toEqual(
    Array.from({ length: 150 }, (_, i) => i + 2),
  );
  const rows = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.projectId, f.project.id));
  const byId = new Map(rows.map((row) => [row.id, row]));
  expect(result.tasks.map((t) => byId.get(t.taskId)!.position)).toEqual(
    Array.from({ length: 150 }, (_, i) => i + 2),
  );
  expect(outcome.events.tasks).toHaveLength(150);
  expect(outcome.events.relations).toHaveLength(2);
  expect(await db.query.taskRelationTable.findMany()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        sourceTaskId: result.tasks[149].taskId,
        targetTaskId: result.tasks[0].taskId,
        relationType: "subtask",
      }),
      expect.objectContaining({
        sourceTaskId: parent.id,
        targetTaskId: result.tasks[1].taskId,
        relationType: "subtask",
      }),
    ]),
  );
  expect(await db.query.labelTable.findMany()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        taskId: result.tasks[0].taskId,
        name: label.name,
        color: label.color,
      }),
    ]),
  );
  expect(await db.query.customFieldValueTable.findMany()).toEqual([
    expect.objectContaining({
      taskId: result.tasks[0].taskId,
      fieldId: field.id,
      value: "hello",
    }),
  ]);
  expect(await db.query.assetTable.findFirst()).toMatchObject({
    id: asset.id,
    taskId: result.tasks[0].taskId,
    surface: "description",
    workspaceId: f.workspace.id,
  });
});

it("dry run leaves tasks, numbers, assets and poisoned positions untouched", async () => {
  const f = await fixture();
  const { label, field, asset } = await resources(f);
  await db.insert(schema.taskTable).values({
    isParentTask: true,
    projectId: f.project.id,
    title: "poisoned",
    status: "to-do",
    columnId: f.columns.todo.id,
    position: MAX_TASK_POSITION,
  });
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 1 })
    .where(eq(schema.projectTable.id, f.project.id));
  const before = await state(f);
  const result = await run(
    f,
    [
      {
        ...items(1)[0],
        labelIds: [label.id],
        customFields: [{ fieldId: field.id, value: "x" }],
        description: `/api/asset/${asset.id}`,
        draftAssetIds: [asset.id],
      },
    ],
    true,
  );
  expect(result).toMatchObject({ dryRun: true, validatedCount: 1 });
  expect(await state(f)).toEqual(before);
});

it("serializes concurrent batches in a project", async () => {
  const f = await fixture();
  const results = await Promise.all([run(f, items(150)), run(f, items(150))]);
  const numbers = results
    .flatMap((result) =>
      result.dryRun ? [] : result.tasks.map((task) => task.number),
    )
    .sort((a, b) => a - b);
  const rows = await db.query.taskTable.findMany();
  expect(numbers).toEqual(Array.from({ length: 300 }, (_, i) => i + 1));
  expect(rows.map((row) => row.position).sort((a, b) => a! - b!)).toEqual(
    numbers,
  );
});

it("compacts positions and rolls the repair back if a later insert fails", async () => {
  const f = await fixture();
  const [old] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "old",
      status: "to-do",
      columnId: f.columns.todo.id,
      position: MAX_TASK_POSITION,
    })
    .returning();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 1 })
    .where(eq(schema.projectTable.id, f.project.id));
  await injectFailure("task", "INSERT", "NEW.title = 'fail'", async () => {
    await expect(run(f, [{ ...items(1)[0], title: "fail" }])).rejects.toThrow();
    expect(
      (await db.query.taskTable.findFirst({
        where: eq(schema.taskTable.id, old.id),
      }))!.position,
    ).toBe(MAX_TASK_POSITION);
    expect((await state(f)).number).toBe(1);
  });
  await run(f, items(2));
  expect(
    (await db.query.taskTable.findMany())
      .map((t) => t.position)
      .sort((a, b) => a! - b!),
  ).toEqual([1, 2, 3]);
});

async function injectFailure(
  table: "task" | "task_relation" | "label" | "custom_field_value" | "asset",
  operation: "INSERT" | "UPDATE",
  condition: string,
  action: () => Promise<void>,
  suppress = false,
) {
  await db.execute(
    sql.raw(
      `CREATE FUNCTION ik4_inject_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${condition} THEN ${suppress ? "RETURN NULL" : "RAISE EXCEPTION 'ik4 injected failure'"}; END IF; RETURN NEW; END $$`,
    ),
  );
  await db.execute(
    sql.raw(
      `CREATE TRIGGER ik4_inject_failure BEFORE ${operation} ON ${table} FOR EACH ROW EXECUTE FUNCTION ik4_inject_failure()`,
    ),
  );
  try {
    await action();
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER ik4_inject_failure ON ${table}`));
    await db.execute(sql.raw("DROP FUNCTION ik4_inject_failure()"));
  }
}

it.each([
  ["task", "INSERT", "NEW.title = 'Task 0'"],
  ["task_relation", "INSERT", "TRUE"],
  ["label", "INSERT", "NEW.task_id IS NOT NULL"],
  ["custom_field_value", "INSERT", "TRUE"],
  ["asset", "UPDATE", "NEW.surface = 'description'"],
] as const)(
  "rolls back all prior writes on failure in %s",
  async (table, operation, condition) => {
    const f = await fixture();
    const { label, field, asset } = await resources(f);
    const before = await state(f);
    const tasks = [
      {
        ...items(2)[0],
        parent: { clientId: "c1" },
        labelIds: [label.id],
        customFields: [{ fieldId: field.id, value: "x" }],
        description: `/api/asset/${asset.id}`,
        draftAssetIds: [asset.id],
      },
      items(2)[1],
    ];
    await injectFailure(table, operation, condition, async () => {
      await expect(run(f, tasks)).rejects.toThrow();
    });
    expect(await state(f)).toEqual(before);
  },
);

it("rejects a partial asset claim and rolls back all writes", async () => {
  const f = await fixture();
  const { asset } = await resources(f);
  const [second] = await db
    .insert(schema.assetTable)
    .values({
      workspaceId: f.workspace.id,
      projectId: f.project.id,
      objectKey: "ik4-second-asset",
      filename: "asset.png",
      mimeType: "image/png",
      size: 12,
      surface: "draft",
      createdBy: f.user.id,
    })
    .returning();
  const before = await state(f);
  const tasks = [
    {
      ...items(1)[0],
      description: `/api/asset/${asset.id} /api/asset/${second.id}`,
      draftAssetIds: [asset.id, second.id],
    },
  ];
  await injectFailure(
    "asset",
    "UPDATE",
    `NEW.id = '${second.id}'`,
    async () => {
      await expect(run(f, tasks)).rejects.toThrow("staged uploads");
    },
    true,
  );
  expect(await state(f)).toEqual(before);
});

it("rejects draft assets owned by another user", async () => {
  const f = await fixture();
  const { asset } = await resources(f);
  const other = await createWorkspaceMember();
  await db
    .update(schema.assetTable)
    .set({ createdBy: other.user.id })
    .where(eq(schema.assetTable.id, asset.id));
  const before = await state(f);
  await expect(
    run(f, [
      {
        ...items(1)[0],
        description: `/api/asset/${asset.id}`,
        draftAssetIds: [asset.id],
      },
    ]),
  ).rejects.toThrow("unavailable");
  expect(await state(f)).toEqual(before);
});

it("rolls back earlier label chunks when the 501st copy fails", async () => {
  const f = await fixture();
  const { label } = await resources(f);
  const [second] = await db
    .insert(schema.labelTable)
    .values({ name: "second", color: "blue", workspaceId: f.workspace.id })
    .returning();
  const before = await state(f);
  const tasks = items(500).map((task, i) => ({
    ...task,
    labelIds: i === 499 ? [label.id, second.id] : [label.id],
  }));
  await injectFailure(
    "label",
    "INSERT",
    "NEW.name = 'second' AND NEW.task_id IS NOT NULL",
    async () => {
      await expect(run(f, tasks)).rejects.toThrow();
    },
  );
  expect(await state(f)).toEqual(before);
});

it("enforces hierarchy rules in the PostgreSQL trigger", async () => {
  const f = await fixture();
  const rows = await db
    .insert(schema.taskTable)
    .values(
      items(4).map((t, index) => ({
        isParentTask: true,
        number: index + 1,
        projectId: f.project.id,
        title: t.title,
        status: t.status,
      })),
    )
    .returning();
  const relation = (sourceTaskId: string, targetTaskId: string) =>
    db
      .insert(schema.taskRelationTable)
      .values({ sourceTaskId, targetTaskId, relationType: "subtask" });
  await relation(rows[0].id, rows[1].id);
  await expect(relation(rows[1].id, rows[2].id)).rejects.toThrow();
  await expect(relation(rows[3].id, rows[1].id)).rejects.toThrow();
  await expect(relation(rows[3].id, rows[0].id)).rejects.toThrow();
  await expect(relation(rows[2].id, rows[2].id)).rejects.toThrow();
  expect(await db.query.taskRelationTable.findMany()).toHaveLength(1);
});

it.each([100, 250, 500])("measures creation of %i tasks", async (count) => {
  const f = await fixture();
  const started = performance.now();
  const result = await run(f, items(count));
  const elapsed = performance.now() - started;
  console.log(`IK4_BENCHMARK ${count} ${elapsed.toFixed(1)} ms`);
  expect(result.dryRun).toBe(false);
  expect(await db.query.taskTable.findMany()).toHaveLength(count);
});

it("checks a repairable dry run without issuing writes or planning IDs", async () => {
  const f = await fixture();
  const { label, field, asset } = await resources(f);
  await db.insert(schema.taskTable).values({
    isParentTask: true,
    projectId: f.project.id,
    title: "existing",
    status: "to-do",
    columnId: f.columns.todo.id,
    position: MAX_TASK_POSITION,
  });
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 1 })
    .where(eq(schema.projectTable.id, f.project.id));
  const before = await state(f);
  const planner = vi.spyOn(taskIdPlanner, "planBulkTaskIds");
  const tables = [
    "project",
    "task",
    "task_relation",
    "label",
    "custom_field_value",
    "asset",
    "bulk_idempotency",
  ];
  await db.execute(
    sql.raw(
      "CREATE FUNCTION ik4_forbid_writes() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'dry run attempted a write'; END $$",
    ),
  );
  for (const table of tables)
    await db.execute(
      sql.raw(
        `CREATE TRIGGER ik4_forbid_writes BEFORE INSERT OR UPDATE OR DELETE ON ${table} FOR EACH STATEMENT EXECUTE FUNCTION ik4_forbid_writes()`,
      ),
    );
  try {
    const result = await run(
      f,
      [
        {
          ...items(1)[0],
          labelIds: [label.id],
          customFields: [{ fieldId: field.id, value: "x" }],
          description: `/api/asset/${asset.id}`,
          draftAssetIds: [asset.id],
        },
      ],
      true,
    );
    expect(bulkCreateDryRunSchema.parse(result)).toMatchObject({
      dryRun: true,
      validatedCount: 1,
    });
    expect(planner).not.toHaveBeenCalled();
    expect(await state(f)).toEqual(before);
  } finally {
    for (const table of tables)
      await db.execute(sql.raw(`DROP TRIGGER ik4_forbid_writes ON ${table}`));
    await db.execute(sql.raw("DROP FUNCTION ik4_forbid_writes()"));
  }
});

it.each(["overflow", "collision"] as const)(
  "rejects task number %s in both modes without writes",
  async (kind) => {
    const f = await fixture();
    if (kind === "overflow") {
      await db
        .update(schema.projectTable)
        .set({ lastTaskNumber: 2_147_483_647 })
        .where(eq(schema.projectTable.id, f.project.id));
    } else {
      await db.insert(schema.taskTable).values({
        isParentTask: true,
        projectId: f.project.id,
        title: "occupied",
        status: "to-do",
        number: 1,
      });
    }
    const before = await state(f);
    for (const dryRun of [true, false])
      await expect(run(f, items(1), dryRun)).rejects.toMatchObject({
        status: 409,
      });
    expect(await state(f)).toEqual(before);
  },
);

it("accepts the last available task number in both modes", async () => {
  const f = await fixture();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 2_147_483_646 })
    .where(eq(schema.projectTable.id, f.project.id));
  expect(await run(f, items(1), true)).toMatchObject({ dryRun: true });
  expect(await run(f, items(1))).toMatchObject({
    dryRun: false,
    tasks: [{ number: 2_147_483_647 }],
  });
});

it.each([
  "label",
  "deleting label",
  "field",
  "parent",
  "subtask parent",
  "asset",
] as const)("rejects invalid %s in both modes without writes", async (kind) => {
  const f = await fixture();
  const { label, field, asset } = await resources(f);
  let task: Record<string, unknown> = items(1)[0];
  if (kind === "label") task = { ...task, labelIds: ["missing"] };
  if (kind === "deleting label") {
    await db
      .update(schema.labelTable)
      .set({ deletionStartedAt: new Date() })
      .where(eq(schema.labelTable.id, label.id));
    task = { ...task, labelIds: [label.id] };
  }
  if (kind === "subtask parent") {
    const parents = await db
      .insert(schema.taskTable)
      .values([
        {
          isParentTask: true,
          projectId: f.project.id,
          title: "parent",
          status: "to-do",
          number: 1,
        },
        {
          isParentTask: true,
          projectId: f.project.id,
          title: "child",
          status: "to-do",
          number: 2,
        },
      ])
      .returning();
    await db.insert(schema.taskRelationTable).values({
      sourceTaskId: parents[0].id,
      targetTaskId: parents[1].id,
      relationType: "subtask",
    });
    await db
      .update(schema.projectTable)
      .set({ lastTaskNumber: 2 })
      .where(eq(schema.projectTable.id, f.project.id));
    task = { ...task, parent: { taskId: parents[1].id } };
  }
  if (kind === "field")
    task = {
      ...task,
      customFields: [
        { fieldId: field.id, value: "x" },
        { fieldId: "missing", value: "x" },
      ],
    };
  if (kind === "parent") task = { ...task, parent: { taskId: "missing" } };
  if (kind === "asset") {
    const other = await createWorkspaceMember();
    await db
      .update(schema.assetTable)
      .set({ createdBy: other.user.id })
      .where(eq(schema.assetTable.id, asset.id));
    task = {
      ...task,
      description: `/api/asset/${asset.id}`,
      draftAssetIds: [asset.id],
    };
  }
  const before = await state(f);
  for (const dryRun of [true, false])
    await expect(run(f, [task], dryRun)).rejects.toMatchObject({
      status: kind === "parent" ? 404 : kind === "deleting label" ? 409 : 400,
    });
  expect(await state(f)).toEqual(before);
});
