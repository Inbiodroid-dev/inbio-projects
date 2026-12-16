import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import * as events from "../../apps/api/src/events";
import { executeBulkCreateInTransaction } from "../../apps/api/src/task/controllers/bulk-create-tasks";
import removeTaskCollaborator from "../../apps/api/src/task/controllers/remove-task-collaborator";
import addTaskCollaborators from "../../apps/api/src/task/controllers/add-task-collaborators";
import { bulkCreateTasksBody } from "../../apps/api/src/task/schema";
import * as subtaskCollaborators from "../../apps/api/src/task/subtask-collaborators";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  addMemberToWorkspace,
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

beforeEach(resetTestDatabase);
const item = {
  clientId: "child",
  title: "Child",
  description: "",
  status: "to-do",
  priority: "low",
};
async function fixture() {
  const f = await createWorkspaceMember({ role: "owner" });
  const { project, columns } = await createProjectFixture({
    workspaceId: f.workspace.id,
  });
  const helper = await addMemberToWorkspace(f.workspace.id);
  const [parent] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: project.id,
      title: "Parent",
      status: "to-do",
      columnId: columns.todo.id,
      number: 1,
      position: 1,
      userId: f.user.id,
    })
    .returning();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 1 })
    .where(eq(schema.projectTable.id, project.id));
  await db
    .insert(schema.taskCollaboratorTable)
    .values({ taskId: parent!.id, userId: helper.id });
  mockAuthenticatedSession(f.user);
  return { ...f, project, parent: parent!, helper, app: createApp().app };
}
function request(
  app: ReturnType<typeof createApp>["app"],
  parent: string,
  tasks: object[],
  key?: string,
  dryRun = false,
) {
  return app.request(`/api/task/${parent}/subtasks/bulk`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify({ tasks, dryRun }),
  });
}
it("validates, creates with inherited assignee and collaborators, and replays without events", async () => {
  const f = await fixture();
  const publish = vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  const tasks = [{ ...item, collaboratorIds: [f.helper.id] }];
  expect(
    (await request(f.app, f.parent.id, tasks, undefined, true)).status,
  ).toBe(200);
  expect(publish).not.toHaveBeenCalled();
  const first = await request(f.app, f.parent.id, tasks, "same");
  expect(first.status).toBe(200);
  const json = (await first.json()) as { tasks: { taskId: string }[] };
  const child = await db.query.taskTable.findFirst({
    where: eq(schema.taskTable.id, json.tasks[0]!.taskId),
  });
  expect(child?.userId).toBe(f.user.id);
  expect(
    await db.query.taskCollaboratorTable.findMany({
      where: eq(schema.taskCollaboratorTable.taskId, child!.id),
    }),
  ).toHaveLength(1);
  expect(
    publish.mock.calls.some(([name]) => name === "task.collaborator_added"),
  ).toBe(true);
  const count = publish.mock.calls.length;
  const replay = await request(f.app, f.parent.id, tasks, "same");
  expect(replay.status).toBe(200);
  expect(await replay.json()).toEqual(json);
  expect(publish).toHaveBeenCalledTimes(count);
  expect(
    (await request(f.app, f.parent.id, [{ ...item, title: "changed" }], "same"))
      .status,
  ).toBe(409);
});
it("rejects forbidden fields and invalid collaborators atomically", async () => {
  const f = await fixture();
  for (const field of ["parent", "parentTaskId", "userId", "isParentTask"])
    expect(
      (
        await request(
          f.app,
          f.parent.id,
          [{ ...item, [field]: "x" }],
          randomUUID(),
        )
      ).status,
    ).toBe(400);
  const other = await addMemberToWorkspace(f.workspace.id);
  expect(
    (
      await request(
        f.app,
        f.parent.id,
        [item, { ...item, clientId: "bad", collaboratorIds: [other.id] }],
        randomUUID(),
      )
    ).status,
  ).toBe(400);
  expect(await db.query.taskTable.findMany()).toHaveLength(1);
});
it("keeps independent keys per parent and supports 500 subtasks", async () => {
  const f = await fixture();
  const [other] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "Other",
      status: "to-do",
      number: 2,
      position: 2,
      userId: f.user.id,
    })
    .returning();
  await db
    .update(schema.projectTable)
    .set({ lastTaskNumber: 2 })
    .where(eq(schema.projectTable.id, f.project.id));
  expect((await request(f.app, f.parent.id, [item], "key")).status).toBe(200);
  expect((await request(f.app, other!.id, [item], "key")).status).toBe(200);
  const many = Array.from({ length: 500 }, (_, index) => ({
    ...item,
    clientId: `child-${index}`,
  }));
  expect((await request(f.app, f.parent.id, many, "large")).status).toBe(200);
});
it("preserves mixed creation and validates forward parent collaborator references", async () => {
  const f = await fixture();
  const tasks = [
    { ...item, collaboratorIds: [f.helper.id], parent: { clientId: "parent" } },
    {
      ...item,
      clientId: "child-2",
      collaboratorIds: [f.helper.id],
      parent: { clientId: "parent-2" },
    },
    {
      ...item,
      clientId: "parent",
      isParentTask: true,
      userId: f.user.id,
      collaboratorIds: [f.helper.id],
    },
    {
      ...item,
      clientId: "parent-2",
      isParentTask: true,
      userId: f.user.id,
      collaboratorIds: [f.helper.id],
    },
  ];
  const response = await f.app.request(`/api/task/bulk/${f.project.id}`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": "mixed" },
    body: JSON.stringify({ tasks }),
  });
  expect(response.status).toBe(200);
  const result = (await response.json()) as { tasks: { taskId: string }[] };
  for (const entry of result.tasks)
    expect(
      await db.query.taskCollaboratorTable.findMany({
        where: eq(schema.taskCollaboratorTable.taskId, entry.taskId),
      }),
    ).toHaveLength(1);
});

it("rechecks permission and parent existence before replay", async () => {
  const f = await fixture();
  expect((await request(f.app, f.parent.id, [item], "key")).status).toBe(200);
  await db
    .update(schema.workspaceUserTable)
    .set({ role: "viewer" })
    .where(eq(schema.workspaceUserTable.userId, f.user.id));
  expect((await request(f.app, f.parent.id, [item], "key")).status).toBe(403);
  await db
    .update(schema.workspaceUserTable)
    .set({ role: "owner" })
    .where(eq(schema.workspaceUserTable.userId, f.user.id));
  // Subtasks go with their parent: one left behind would be neither.
  await db
    .delete(schema.taskTable)
    .where(eq(schema.taskTable.projectId, f.project.id));
  expect((await request(f.app, f.parent.id, [item], "key")).status).toBe(404);
});
it("serializes concurrent retries with the same key", async () => {
  const f = await fixture();
  const publish = vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  const [a, b] = await Promise.all([
    request(f.app, f.parent.id, [item], "concurrent"),
    request(f.app, f.parent.id, [item], "concurrent"),
  ]);
  expect(a.status).toBe(200);
  expect(b.status).toBe(200);
  expect(await a.json()).toEqual(await b.json());
  expect(await db.query.taskTable.findMany()).toHaveLength(2);
  expect(
    publish.mock.calls.filter(([name]) => name === "task.created"),
  ).toHaveLength(1);
});
it("returns a conflict when a parent moved and its previous key remains", async () => {
  const f = await fixture();
  expect((await request(f.app, f.parent.id, [item], "move-key")).status).toBe(
    200,
  );
  const other = await createProjectFixture({ workspaceId: f.workspace.id });
  await db
    .update(schema.taskTable)
    .set({ projectId: other.project.id })
    .where(eq(schema.taskTable.id, f.parent.id));
  expect((await request(f.app, f.parent.id, [item], "move-key")).status).toBe(
    409,
  );
});

it("serializes bulk subtask creation against removing a parent collaborator", async () => {
  const f = await fixture();
  vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  let signalCreated!: () => void;
  let releaseCommit!: () => void;
  const created = new Promise<void>((resolve) => {
    signalCreated = resolve;
  });
  const commit = new Promise<void>((resolve) => {
    releaseCommit = resolve;
  });
  let backendPid = 0;
  const creation = db.transaction(async (tx) => {
    const pid = await tx.execute(sql`select pg_backend_pid() as pid`);
    backendPid = Number(pid.rows[0]!.pid);
    const result = await executeBulkCreateInTransaction(tx, {
      projectId: f.project.id,
      currentUserId: f.user.id,
      parentTaskId: f.parent.id,
      expectedWorkspaceId: f.workspace.id,
      idempotencyKey: "collaborator-race",
      body: bulkCreateTasksBody.parse({
        tasks: [
          {
            ...item,
            collaboratorIds: [f.helper.id],
            parent: { taskId: f.parent.id },
          },
        ],
      }),
    });
    signalCreated();
    await commit;
    return result;
  });
  let removal: ReturnType<typeof removeTaskCollaborator> | undefined;
  try {
    await Promise.race([
      created,
      creation.then(() => {
        throw new Error("Creation committed before barrier");
      }),
    ]);
    removal = removeTaskCollaborator({
      id: f.parent.id,
      collaboratorId: f.helper.id,
      currentUserId: f.user.id,
    });
    let blocked = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const state = await db.execute(
        sql`select exists (select 1 from pg_stat_activity where ${backendPid} = any(pg_blocking_pids(pid))) as blocked`,
      );
      if (state.rows[0]?.blocked === true) {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(blocked).toBe(true);
  } finally {
    releaseCommit();
  }
  const outcome = await creation;
  await removal;
  if (!("result" in outcome)) throw new Error("Expected execution result");
  const childId = outcome.result.tasks[0]!.taskId;
  const rows = await db
    .select()
    .from(schema.taskCollaboratorTable)
    .where(
      inArray(schema.taskCollaboratorTable.taskId, [f.parent.id, childId]),
    );
  expect(rows.filter((row) => row.userId === f.helper.id)).toEqual([]);
});

it("rejects creation when removal commits first while the request waits", async () => {
  const f = await fixture();
  vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  const original = subtaskCollaborators.removeCollaboratorFromSubtasks;
  let signalRemoved!: () => void;
  let releaseRemoval!: () => void;
  const removed = new Promise<void>((resolve) => {
    signalRemoved = resolve;
  });
  const commit = new Promise<void>((resolve) => {
    releaseRemoval = resolve;
  });
  let backendPid = 0;
  vi.spyOn(
    subtaskCollaborators,
    "removeCollaboratorFromSubtasks",
  ).mockImplementation(async (tx, input) => {
    const result = await original(tx, input);
    const pid = await tx.execute(sql`select pg_backend_pid() as pid`);
    backendPid = Number(pid.rows[0]!.pid);
    signalRemoved();
    await commit;
    return result;
  });
  const removal = removeTaskCollaborator({
    id: f.parent.id,
    collaboratorId: f.helper.id,
    currentUserId: f.user.id,
  });
  let creation: Promise<Response> | undefined;
  try {
    await Promise.race([
      removed,
      removal.then(() => {
        throw new Error("Removal committed before barrier");
      }),
    ]);
    creation = request(
      f.app,
      f.parent.id,
      [{ ...item, collaboratorIds: [f.helper.id] }],
      "remove-first",
    );
    let blocked = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const state = await db.execute(
        sql`select exists (select 1 from pg_stat_activity where ${backendPid} = any(pg_blocking_pids(pid))) as blocked`,
      );
      if (state.rows[0]?.blocked === true) {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(blocked).toBe(true);
  } finally {
    releaseRemoval();
  }
  await removal;
  expect((await creation!).status).toBe(400);
  expect(await db.query.taskTable.findMany()).toHaveLength(1);
  expect(
    await db.query.taskCollaboratorTable.findMany({
      where: eq(schema.taskCollaboratorTable.userId, f.helper.id),
    }),
  ).toHaveLength(0);
});

it("serializes adding a collaborator to an existing subtask against removing them from its parent", async () => {
  const f = await fixture();
  vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  const [child] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "Child",
      status: "to-do",
      number: 2,
      position: 2,
      userId: f.user.id,
    })
    .returning();
  await db.insert(schema.taskRelationTable).values({
    sourceTaskId: f.parent.id,
    targetTaskId: child!.id,
    relationType: "subtask",
  });
  const original = subtaskCollaborators.removeCollaboratorFromSubtasks;
  let signalRemoved!: () => void;
  let releaseRemoval!: () => void;
  const removed = new Promise<void>((resolve) => {
    signalRemoved = resolve;
  });
  const commit = new Promise<void>((resolve) => {
    releaseRemoval = resolve;
  });
  let backendPid = 0;
  vi.spyOn(
    subtaskCollaborators,
    "removeCollaboratorFromSubtasks",
  ).mockImplementation(async (tx, input) => {
    const result = await original(tx, input);
    const pid = await tx.execute(sql`select pg_backend_pid() as pid`);
    backendPid = Number(pid.rows[0]!.pid);
    signalRemoved();
    await commit;
    return result;
  });
  const removal = removeTaskCollaborator({
    id: f.parent.id,
    collaboratorId: f.helper.id,
    currentUserId: f.user.id,
  });
  let addition: Promise<unknown> | undefined;
  try {
    await Promise.race([
      removed,
      removal.then(() => {
        throw new Error("Removal committed before barrier");
      }),
    ]);
    addition = addTaskCollaborators({
      id: child!.id,
      userIds: [f.helper.id],
      currentUserId: f.user.id,
    });
    let blocked = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const state = await db.execute(
        sql`select exists (select 1 from pg_stat_activity where ${backendPid} = any(pg_blocking_pids(pid))) as blocked`,
      );
      if (state.rows[0]?.blocked === true) {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(blocked).toBe(true);
  } finally {
    releaseRemoval();
  }
  await removal;
  await expect(addition).rejects.toMatchObject({ status: 400 });
  expect(
    await db.query.taskCollaboratorTable.findMany({
      where: eq(schema.taskCollaboratorTable.userId, f.helper.id),
    }),
  ).toHaveLength(0);
});
