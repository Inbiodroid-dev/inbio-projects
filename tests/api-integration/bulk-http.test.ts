import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import * as events from "../../apps/api/src/events";
import { mockAnonymousSession, mockAuthenticatedSession } from "./helpers/auth";
import { ensureTestDatabaseMigrated } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const cleanup: { workspaceId: string; userId: string }[] = [];
beforeAll(ensureTestDatabaseMigrated);
afterEach(async () => {
  vi.restoreAllMocks();
  for (const entry of cleanup.splice(0)) {
    await db
      .delete(schema.workspaceTable)
      .where(eq(schema.workspaceTable.id, entry.workspaceId));
    await db
      .delete(schema.userTable)
      .where(eq(schema.userTable.id, entry.userId));
  }
});
const userByApp = new WeakMap<object, string>();
async function fixture(role = "owner") {
  const member = await createWorkspaceMember({ role });
  cleanup.push({ workspaceId: member.workspace.id, userId: member.user.id });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  mockAuthenticatedSession(member.user);
  const { app } = createApp();
  userByApp.set(app, member.user.id);
  return { ...member, project, app };
}
// Every task needs an assignee: the caller, unless the task is a subtask.
function withAssignee(app: object, body: unknown) {
  const { tasks } = body as { tasks?: Record<string, unknown>[] };
  if (!Array.isArray(tasks)) return body;
  return {
    ...(body as object),
    tasks: tasks.map((task) => {
      if (!("clientId" in task)) return task;
      const assigned =
        task.parent || task.userId
          ? task
          : { ...task, userId: userByApp.get(app) };
      return assigned.parent || assigned.isParentTask !== undefined
        ? assigned
        : { ...assigned, isParentTask: true };
    }),
  };
}
function request(
  app: ReturnType<typeof createApp>["app"],
  projectId: string,
  method: "POST" | "PATCH",
  body: unknown,
  key?: string,
) {
  return app.request(`/api/task/bulk/${projectId}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(method === "POST" ? withAssignee(app, body) : body),
  });
}
const item = {
  clientId: "one",
  title: "Created",
  description: "",
  priority: "low",
  status: "to-do",
};
it("creates and patches through HTTP, publishing after commit only once", async () => {
  const f = await fixture();
  const seen: string[] = [];
  const publish = vi
    .spyOn(events, "publishEvent")
    .mockImplementation(async (type, data) => {
      if (type === "task.created") {
        const taskId = (data as { taskId: string }).taskId;
        const [row] = await db
          .select()
          .from(schema.taskTable)
          .where(eq(schema.taskTable.id, taskId));
        expect(row?.title).toBe("Created");
      }
      seen.push(type);
    });
  const body = { tasks: [item] };
  expect((await request(f.app, f.project.id, "POST", body)).status).toBe(400);
  const key = randomUUID();
  const created = await request(f.app, f.project.id, "POST", body, key);
  expect(created.status).toBe(200);
  const result = (await created.json()) as { tasks: { taskId: string }[] };
  expect(seen).toContain("task.created");
  const calls = publish.mock.calls.length;
  expect((await request(f.app, f.project.id, "POST", body, key)).status).toBe(
    200,
  );
  expect(publish).toHaveBeenCalledTimes(calls);
  const patch = {
    tasks: [
      {
        taskId: result.tasks[0]!.taskId,
        changes: { title: "Updated", status: "done" },
      },
    ],
  };
  expect(
    (await request(f.app, f.project.id, "PATCH", patch, "update")).status,
  ).toBe(200);
  expect(seen).toContain("task.title_changed");
  expect(seen).toContain("task.status_changed");
  expect(seen).toContain("task.updated");
  const afterPatch = publish.mock.calls.length;
  expect(
    (await request(f.app, f.project.id, "PATCH", patch, "update")).status,
  ).toBe(200);
  expect(publish).toHaveBeenCalledTimes(afterPatch);
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "PATCH",
        {
          tasks: [
            {
              taskId: result.tasks[0]!.taskId,
              changes: { title: "different" },
            },
          ],
        },
        "update",
      )
    ).status,
  ).toBe(409);
});
it("does not publish for dry run or validation rollback", async () => {
  const f = await fixture();
  const publish = vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  expect(
    (
      await request(f.app, f.project.id, "POST", {
        dryRun: true,
        tasks: [item],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "POST",
        { tasks: [{ ...item, status: "missing" }] },
        "invalid",
      )
    ).status,
  ).toBe(400);
  expect(publish).not.toHaveBeenCalled();
  expect(
    await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.projectId, f.project.id)),
  ).toHaveLength(0);
});
it("requires authentication, permissions and project access before replay", async () => {
  const f = await fixture();
  const body = { tasks: [item] };
  expect(
    (await request(f.app, f.project.id, "POST", body, "replay")).status,
  ).toBe(200);
  await db
    .update(schema.workspaceUserTable)
    .set({ role: "viewer" })
    .where(eq(schema.workspaceUserTable.userId, f.user.id));
  expect(
    (await request(f.app, f.project.id, "POST", body, "replay")).status,
  ).toBe(403);
  mockAnonymousSession();
  expect(
    (await request(f.app, f.project.id, "POST", body, "replay")).status,
  ).toBe(401);
  vi.restoreAllMocks();
  const outsider = await fixture();
  expect([403, 404]).toContain(
    (await request(outsider.app, f.project.id, "POST", body, "replay")).status,
  );
});
it("creates with an assignee without task:assign, requires it to patch and preserves legacy bulk", async () => {
  const f = await fixture("member");
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "POST",
        { tasks: [{ ...item, userId: f.user.id }] },
        "assign",
      )
    ).status,
  ).toBe(200);
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "existing",
      status: "to-do",
      number: 2,
    })
    .returning();
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "PATCH",
        { tasks: [{ taskId: task!.id, changes: { userId: f.user.id } }] },
        "assign",
      )
    ).status,
  ).toBe(403);
  const legacy = await f.app.request("/api/task/bulk", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      taskIds: [task!.id],
      operation: "updatePriority",
      value: "high",
    }),
  });
  expect(legacy.status).toBe(200);
});
it("allows idempotency-key in CORS preflight", async () => {
  const { app } = createApp();
  const response = await app.request("/api/task/bulk/project", {
    method: "OPTIONS",
    headers: {
      origin: "http://localhost:5173",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,idempotency-key",
    },
  });
  expect(
    response.headers.get("access-control-allow-headers")?.toLowerCase(),
  ).toContain("idempotency-key");
});
it("requires label and task update permissions for resources and relations", async () => {
  const f = await fixture("limited");
  await db.insert(schema.workspaceRoleTable).values({
    workspaceId: f.workspace.id,
    role: "limited",
    permission: JSON.stringify({
      project: ["read"],
      task: ["create", "read", "update"],
    }),
  });
  const [label] = await db
    .insert(schema.labelTable)
    .values({ workspaceId: f.workspace.id, name: "label", color: "red" })
    .returning();
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "task",
      number: 1,
    })
    .returning();
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "POST",
        { tasks: [{ ...item, labelIds: [label!.id] }] },
        "label-create",
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "PATCH",
        {
          tasks: [
            { taskId: task!.id, changes: { labels: { add: [label!.id] } } },
          ],
        },
        "label-patch",
      )
    ).status,
  ).toBe(403);
  await db
    .update(schema.workspaceRoleTable)
    .set({
      permission: JSON.stringify({
        project: ["read"],
        task: ["create", "read"],
      }),
    })
    .where(eq(schema.workspaceRoleTable.role, "limited"));
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "POST",
        { tasks: [{ ...item, parent: { taskId: task!.id } }] },
        "parent",
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "POST",
        {
          tasks: [
            { ...item, customFields: [{ fieldId: "missing", value: "x" }] },
          ],
        },
        "field",
      )
    ).status,
  ).toBe(403);
});
it("returns no patch events for dry runs or invalid resources", async () => {
  const f = await fixture();
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      title: "original",
      number: 1,
    })
    .returning();
  const publish = vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  expect(
    (
      await request(f.app, f.project.id, "PATCH", {
        dryRun: true,
        tasks: [{ taskId: task!.id, changes: { title: "preview" } }],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await request(
        f.app,
        f.project.id,
        "PATCH",
        {
          tasks: [
            { taskId: task!.id, changes: { title: "changed" } },
            { taskId: "missing", changes: { title: "x" } },
          ],
        },
        "rollback",
      )
    ).status,
  ).toBe(404);
  expect(publish).not.toHaveBeenCalled();
  expect(
    (
      await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, task!.id))
    )[0]?.title,
  ).toBe("original");
});
it("documents both routes and the idempotency header in OpenAPI", async () => {
  const { app } = createApp();
  const spec = (await (await app.request("/api/openapi")).json()) as {
    paths: Record<
      string,
      Record<string, { parameters?: { name: string; in: string }[] }>
    >;
  };
  for (const method of ["post", "patch"]) {
    expect(spec.paths["/task/bulk/{projectId}"]?.[method]?.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "idempotency-key", in: "header" }),
      ]),
    );
  }
});
it("publishes relation and label snapshots after commit on creation and removal", async () => {
  const f = await fixture();
  const [label] = await db
    .insert(schema.labelTable)
    .values({ workspaceId: f.workspace.id, name: "label", color: "red" })
    .returning();
  const publish = vi.spyOn(events, "publishEvent").mockResolvedValue(undefined);
  const created = await request(
    f.app,
    f.project.id,
    "POST",
    {
      tasks: [
        item,
        {
          ...item,
          clientId: "child",
          parent: { clientId: "one" },
          labelIds: [label!.id],
        },
      ],
    },
    "children",
  );
  expect(created.status).toBe(200);
  const body = (await created.json()) as {
    tasks: { clientId: string; taskId: string }[];
  };
  const childId = body.tasks.find((task) => task.clientId === "child")!.taskId;
  const parentId = body.tasks.find((task) => task.clientId === "one")!.taskId;
  expect(publish).toHaveBeenCalledWith(
    "task-relation.created",
    expect.objectContaining({ taskId: parentId, targetTaskId: childId }),
  );
  expect(publish).toHaveBeenCalledWith(
    "task.label_assigned",
    expect.objectContaining({
      taskId: childId,
      task: {
        id: childId,
        projectId: f.project.id,
        workspaceId: f.workspace.id,
      },
      label: expect.objectContaining({ taskId: childId, name: "label" }),
    }),
  );
  publish.mockClear();
  const removed = await request(
    f.app,
    f.project.id,
    "PATCH",
    {
      tasks: [
        { taskId: childId, changes: { labels: { remove: [label!.id] } } },
      ],
    },
    "remove-label",
  );
  expect(removed.status).toBe(200);
  expect(publish).toHaveBeenCalledWith(
    "task.label_unassigned",
    expect.objectContaining({
      taskId: childId,
      task: {
        id: childId,
        projectId: f.project.id,
        workspaceId: f.workspace.id,
      },
      label: expect.objectContaining({ taskId: childId, name: "label" }),
    }),
  );
});
