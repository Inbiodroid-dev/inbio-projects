import { eq, sql } from "drizzle-orm";
import { beforeEach, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { executeIdempotentBulk } from "../../apps/api/src/bulk-idempotency/execute-idempotent-bulk";
import {
  executeBulkCreateInTransaction,
  prepareBulkCreateTransaction,
} from "../../apps/api/src/task/controllers/bulk-create-tasks";
import { bulkCreateTasksBody } from "../../apps/api/src/task/schema";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

beforeEach(resetTestDatabase);
async function fixture() {
  const { user, workspace } = await createWorkspaceMember();
  const { project } = await createProjectFixture({ workspaceId: workspace.id });
  return { user, workspace, project };
}
const body = (userId: string, title = "task", dryRun = false) =>
  bulkCreateTasksBody.parse({
    dryRun,
    tasks: [
      {
        clientId: "c",
        title,
        status: "to-do",
        priority: "low",
        description: "",
        userId,
        isParentTask: true,
      },
    ],
  });
function run(
  f: Awaited<ReturnType<typeof fixture>>,
  key: string | undefined,
  title = "task",
  dryRun = false,
) {
  return prepareBulkCreateTransaction({
    projectId: f.project.id,
    currentUserId: f.user.id,
    body: body(f.user.id, title, dryRun),
    idempotencyKey: key,
  });
}

it("replays the original response and IDs without repeating mutations or event data", async () => {
  const f = await fixture();
  const first = await run(f, " key ");
  const second = await run(f, "key");
  expect(first).toMatchObject({ replayed: false });
  expect(second).toMatchObject({ replayed: true, events: null });
  if (!("result" in first) || !("result" in second))
    throw Error("expected results");
  expect(second.result).toEqual(first.result);
  expect(await db.select().from(schema.taskTable)).toHaveLength(1);
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(1);
  expect(
    (
      await db.query.projectTable.findFirst({
        where: eq(schema.projectTable.id, f.project.id),
      })
    )?.lastTaskNumber,
  ).toBe(1);
  await expect(run(f, "key", "different")).rejects.toMatchObject({
    status: 409,
  });
  expect(await db.select().from(schema.taskTable)).toHaveLength(1);
});

it("executes a concurrent identical request exactly once", async () => {
  const f = await fixture();
  const [a, b] = await Promise.all([
    run(f, "concurrent"),
    run(f, "concurrent"),
  ]);
  expect("result" in a && "result" in b && a.result).toEqual(
    "result" in b && b.result,
  );
  expect(
    [a, b].filter((outcome) => "replayed" in outcome && outcome.replayed),
  ).toHaveLength(1);
  expect(await db.select().from(schema.taskTable)).toHaveLength(1);
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(1);
});

it("rolls back the key after failure and permits a retry", async () => {
  const f = await fixture();
  await db.execute(
    sql.raw(
      "CREATE FUNCTION ik4_idempotency_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected'; END $$",
    ),
  );
  await db.execute(
    sql.raw(
      "CREATE TRIGGER ik4_idempotency_failure BEFORE INSERT ON task FOR EACH ROW EXECUTE FUNCTION ik4_idempotency_failure()",
    ),
  );
  try {
    await expect(run(f, "retry")).rejects.toThrow();
  } finally {
    await db.execute(sql.raw("DROP TRIGGER ik4_idempotency_failure ON task"));
    await db.execute(sql.raw("DROP FUNCTION ik4_idempotency_failure()"));
  }
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(0);
  expect(await db.select().from(schema.taskTable)).toHaveLength(0);
  expect(await run(f, "retry")).toMatchObject({ replayed: false });
  expect(await db.select().from(schema.taskTable)).toHaveLength(1);
});

it("does not require or consume a key for dry runs and requires a valid key for execution", async () => {
  const f = await fixture();
  expect(await run(f, "same", "task", true)).toMatchObject({ dryRun: true });
  expect(await run(f, undefined, "task", true)).toMatchObject({ dryRun: true });
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(0);
  for (const key of [undefined, " ", "a".repeat(129)])
    await expect(run(f, key)).rejects.toMatchObject({ status: 400 });
  expect(await db.select().from(schema.taskTable)).toHaveLength(0);
  expect(await run(f, "same")).toMatchObject({ replayed: false });
});

it("isolates identical keys by user, project, workspace and operation", async () => {
  const f = await fixture();
  const other = await fixture();
  let executions = 0;
  const base = {
    workspaceId: f.workspace.id,
    projectId: f.project.id,
    userId: f.user.id,
    operation: "bulk-create" as const,
    key: "scope",
  };
  const scopes = [
    base,
    { ...base, userId: other.user.id },
    { ...base, projectId: other.project.id },
    { ...base, workspaceId: other.workspace.id },
    { ...base, operation: "bulk-update" as const },
  ];
  for (const scope of scopes) {
    const call = () =>
      db.transaction((tx) =>
        executeIdempotentBulk(
          tx,
          scope,
          { x: 1 },
          (value) => value as { n: number },
          async () => ({ result: { n: ++executions }, events: [] }),
        ),
      );
    const first = await call();
    const replay = await call();
    expect(first.replayed).toBe(false);
    expect(replay).toMatchObject({
      result: first.result,
      replayed: true,
      events: null,
    });
  }
  expect(executions).toBe(5);
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(5);
});

it("rolls back an externally managed transaction, including its idempotency record", async () => {
  const f = await fixture();
  await expect(
    db.transaction(async (tx) => {
      await executeBulkCreateInTransaction(tx, {
        projectId: f.project.id,
        currentUserId: f.user.id,
        body: body(f.user.id),
        idempotencyKey: "external",
      });
      throw new Error("abort outer transaction");
    }),
  ).rejects.toThrow("abort outer transaction");
  expect(await db.select().from(schema.taskTable)).toHaveLength(0);
  expect(await db.select().from(schema.bulkIdempotencyTable)).toHaveLength(0);
  expect(await run(f, "external")).toMatchObject({ replayed: false });
});

it("serializes competing claims in the reusable helper without a project lock", async () => {
  const f = await fixture();
  let executions = 0;
  const scope = {
    workspaceId: f.workspace.id,
    projectId: f.project.id,
    userId: f.user.id,
    operation: "bulk-update" as const,
    key: "helper-race",
  };
  const call = () =>
    db.transaction((tx) =>
      executeIdempotentBulk(
        tx,
        scope,
        { tasks: [1] },
        (value) => value as { n: number },
        async () => {
          executions++;
          await tx.execute(sql`select pg_sleep(0.1)`);
          return { result: { n: executions }, events: [] };
        },
      ),
    );
  const [first, second] = await Promise.all([call(), call()]);
  expect(executions).toBe(1);
  expect(first.result).toEqual(second.result);
  expect([first.replayed, second.replayed].sort()).toEqual([false, true]);
});
