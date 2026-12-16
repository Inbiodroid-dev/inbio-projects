import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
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

async function fixture(role = "owner") {
  const member = await createWorkspaceMember({ role });
  cleanup.push({ workspaceId: member.workspace.id, userId: member.user.id });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  mockAuthenticatedSession(member.user);
  const { app } = createApp();
  return { ...member, project, app };
}
type App = Awaited<ReturnType<typeof fixture>>["app"];

const send = (app: App, method: string, path: string, body?: unknown) =>
  app.request(`/api/recurrence${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const body = (
  f: { project: { id: string }; user: { id: string } },
  over = {},
) => ({
  projectId: f.project.id,
  frequency: "monthly",
  monthDay: 1,
  timeZone: "UTC",
  startDate: "2030-01-01T09:00:00.000Z",
  dueDate: "2030-01-05T09:00:00.000Z",
  template: {
    title: "Inventory {YYYY}-{MM}",
    status: "to-do",
    userId: f.user.id,
  },
  ...over,
});

it("creates a recurrence whose first run is the first matching day", async () => {
  const f = await fixture();
  const response = await send(f.app, "POST", "", body(f));
  expect(response.status).toBe(200);
  const created = (await response.json()) as Record<string, unknown>;
  expect(created).toMatchObject({
    frequency: "monthly",
    durationMinutes: 4 * 24 * 60,
    startTime: "09:00",
    enabled: true,
    createdBy: f.user.id,
    nextRunAt: "2030-01-01T09:00:00.000Z",
  });
  const list = await send(f.app, "GET", `/project/${f.project.id}`);
  expect(await list.json()).toHaveLength(1);
});

it("requires both dates, in order", async () => {
  const f = await fixture();
  const { startDate: _start, ...withoutStart } = body(f);
  expect((await send(f.app, "POST", "", withoutStart)).status).toBe(400);
  const backwards = await send(
    f.app,
    "POST",
    "",
    body(f, { dueDate: "2029-12-31T00:00:00.000Z" }),
  );
  expect(backwards.status).toBe(400);
});

it("rejects an unknown placeholder, a bad column, a foreign assignee and a weekly-only field", async () => {
  const f = await fixture();
  const template = (over: object) => ({ ...body(f).template, ...over });
  const cases = [
    body(f, { template: template({ title: "Check {foo}" }) }),
    body(f, { template: template({ status: "nowhere" }) }),
    body(f, { template: template({ userId: "stranger" }) }),
    body(f, { weekdays: [1] }),
    body(f, { timeZone: "Mars/Olympus" }),
  ];
  for (const payload of cases)
    expect([400, 403]).toContain(
      (await send(f.app, "POST", "", payload)).status,
    );
  expect(
    await db
      .select()
      .from(schema.taskRecurrenceTable)
      .where(eq(schema.taskRecurrenceTable.projectId, f.project.id)),
  ).toHaveLength(0);
});

it("pauses, resumes looking forward, and keeps generated tasks when deleted", async () => {
  const f = await fixture();
  const created = (await (await send(f.app, "POST", "", body(f))).json()) as {
    id: string;
  };
  const paused = await send(f.app, "PATCH", `/${created.id}`, {
    enabled: false,
  });
  expect(await paused.json()).toMatchObject({ enabled: false });
  const resumed = (await (
    await send(f.app, "PATCH", `/${created.id}`, { enabled: true })
  ).json()) as { nextRunAt: string };
  expect(new Date(resumed.nextRunAt).getTime()).toBeGreaterThan(Date.now());

  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      number: 1,
      title: "generated",
      status: "to-do",
      userId: f.user.id,
      recurrenceId: created.id,
      recurrenceOccurrence: new Date("2030-01-01T09:00:00Z"),
    })
    .returning();
  expect((await send(f.app, "DELETE", `/${created.id}`)).status).toBe(200);
  const [kept] = await db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.id, task!.id));
  expect(kept?.recurrenceId).toBeNull();
});

it("refuses to create the same occurrence twice", async () => {
  const f = await fixture();
  const created = (await (await send(f.app, "POST", "", body(f))).json()) as {
    id: string;
  };
  const insert = () =>
    db.insert(schema.taskTable).values({
      isParentTask: true,
      projectId: f.project.id,
      number: Math.floor(Math.random() * 1e6),
      title: "generated",
      status: "to-do",
      userId: f.user.id,
      recurrenceId: created.id,
      recurrenceOccurrence: new Date("2030-02-01T09:00:00Z"),
    });
  await insert();
  await expect(insert()).rejects.toThrow();
});

it("hides a project's recurrences from someone outside its workspace", async () => {
  const f = await fixture();
  const other = await createWorkspaceMember({ role: "owner" });
  cleanup.push({ workspaceId: other.workspace.id, userId: other.user.id });
  mockAuthenticatedSession(other.user);
  const response = await send(f.app, "GET", `/project/${f.project.id}`);
  expect([403, 404]).toContain(response.status);
});

it("previews a title and lists the placeholders it does not know", async () => {
  const f = await fixture();
  const query = new URLSearchParams({
    title: "Inventory {YYYY}-{MM} {nope}",
    date: "2030-03-15T09:00:00.000Z",
    timeZone: "UTC",
  });
  const response = await send(
    f.app,
    "GET",
    `/project/${f.project.id}/title-preview?${query}`,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    unknownPlaceholders: ["nope"],
  });
  const bad = await send(
    f.app,
    "GET",
    `/project/${f.project.id}/title-preview?${new URLSearchParams({ title: "x", date: "nope" })}`,
  );
  expect(bad.status).toBe(400);
});

it("completes a generated task from the recurrence once it has the details", async () => {
  const f = await fixture();
  const created = (await (
    await send(
      f.app,
      "POST",
      "",
      body(f, {
        template: { ...body(f).template, required: ["collaborators"] },
      }),
    )
  ).json()) as { id: string };
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId: f.project.id,
      userId: f.user.id,
      title: "Generated",
      number: 1,
      status: "to-do",
      recurrenceId: created.id,
      recurrenceOccurrence: new Date("2030-01-01T09:00:00Z"),
      pendingSetup: ["collaborators"],
    })
    .returning();
  const other = await createWorkspaceMember({ role: "member" });
  await db.insert(schema.workspaceUserTable).values({
    workspaceId: f.workspace.id,
    userId: other.user.id,
    role: "member",
    joinedAt: new Date(),
  });
  cleanup.push({ workspaceId: other.workspace.id, userId: other.user.id });

  const stillEmpty = await send(
    f.app,
    "POST",
    `/${created.id}/apply/${task?.id}`,
  );
  expect(await stillEmpty.json()).toMatchObject({
    pendingSetup: ["collaborators"],
  });

  await send(f.app, "PATCH", `/${created.id}`, {
    template: { collaboratorIds: [other.user.id] },
  });
  const applied = await send(f.app, "POST", `/${created.id}/apply/${task?.id}`);
  expect(applied.status).toBe(200);
  expect(await applied.json()).toMatchObject({ pendingSetup: [] });

  const foreign = await send(f.app, "POST", `/${created.id}/apply/nonexistent`);
  expect(foreign.status).toBe(404);
});

it("keeps the rest of the template when an update changes only the title", async () => {
  const f = await fixture();
  const created = (await (
    await send(
      f.app,
      "POST",
      "",
      body(f, {
        template: {
          ...body(f).template,
          priority: "high",
          required: ["labels"],
          subtasks: [{ title: "Count" }],
        },
      }),
    )
  ).json()) as { id: string };
  const updated = await send(f.app, "PATCH", `/${created.id}`, {
    template: { title: "Renamed" },
  });
  expect(updated.status).toBe(200);
  expect(await updated.json()).toMatchObject({
    template: {
      title: "Renamed",
      priority: "high",
      required: ["labels"],
      subtasks: [{ title: "Count" }],
      userId: f.user.id,
    },
  });
});
