import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { generateDueRecurrences } from "../../apps/api/src/recurrence/generate-due-recurrences";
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

async function fixture(
  over: Partial<typeof schema.taskRecurrenceTable.$inferInsert> = {},
) {
  const member = await createWorkspaceMember({ role: "owner" });
  cleanup.push({ workspaceId: member.workspace.id, userId: member.user.id });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  const anchor = new Date("2026-01-01T09:00:00Z");
  const [recurrence] = await db
    .insert(schema.taskRecurrenceTable)
    .values({
      projectId: project.id,
      createdBy: member.user.id,
      frequency: "daily",
      interval: 1,
      timeZone: "UTC",
      startTime: "09:00",
      anchorAt: anchor,
      durationMinutes: 24 * 60,
      template: {
        title: "Inventory {YYYY}-{MM}-{DD} #{n}",
        description: null,
        priority: "low",
        status: "to-do",
        userId: member.user.id,
        parentTaskId: null,
        collaboratorIds: [],
        labelIds: [],
        customFields: [],
        integrationId: null,
        subtasks: [{ title: "Count shelves" }],
        required: [],
      },
      nextRunAt: anchor,
      ...over,
    })
    .returning();
  return { ...member, project, recurrence: recurrence! };
}
const tasksOf = (recurrenceId: string) =>
  db
    .select()
    .from(schema.taskTable)
    .where(eq(schema.taskTable.recurrenceId, recurrenceId))
    .orderBy(schema.taskTable.number);

it("creates the occurrence that is due, with its title, dates and subtasks", async () => {
  const f = await fixture();
  const now = new Date("2026-01-01T09:30:00Z");
  expect(await generateDueRecurrences(now)).toEqual({ degraded: false });
  const [task, ...others] = await tasksOf(f.recurrence.id);
  expect(others).toHaveLength(0);
  expect(task).toMatchObject({
    title: "Inventory 2026-01-01 #1",
    userId: f.user.id,
    pendingSetup: [],
  });
  expect(task?.startDate).toEqual(new Date("2026-01-01T09:00:00Z"));
  expect(task?.dueDate).toEqual(new Date("2026-01-02T09:00:00Z"));
  const subtasks = await db
    .select()
    .from(schema.taskRelationTable)
    .where(eq(schema.taskRelationTable.sourceTaskId, task!.id));
  expect(subtasks).toHaveLength(1);
  const [after] = await db
    .select()
    .from(schema.taskRecurrenceTable)
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  expect(after).toMatchObject({
    nextRunAt: new Date("2026-01-02T09:00:00Z"),
    occurrencesCreated: 1,
    enabled: true,
  });
});

it("never duplicates an occurrence, even when two runs overlap", async () => {
  const f = await fixture();
  const now = new Date("2026-01-01T09:30:00Z");
  await Promise.all([
    generateDueRecurrences(now),
    generateDueRecurrences(now),
    generateDueRecurrences(now),
  ]);
  await generateDueRecurrences(now);
  const parents = (await tasksOf(f.recurrence.id)).filter(
    (task) => task.recurrenceOccurrence,
  );
  expect(parents).toHaveLength(1);
});

it("after downtime creates only the missed occurrences that have not ended", async () => {
  const f = await fixture({ durationMinutes: 3 * 24 * 60 });
  await generateDueRecurrences(new Date("2026-01-20T12:00:00Z"));
  const occurrences = (await tasksOf(f.recurrence.id))
    .map((task) => task.recurrenceOccurrence?.toISOString().slice(0, 10))
    .filter(Boolean);
  expect(occurrences).toEqual(["2026-01-18", "2026-01-19", "2026-01-20"]);
});

it("flags required details that are missing and tells the creator", async () => {
  const f = await fixture();
  await db
    .update(schema.taskRecurrenceTable)
    .set({
      template: {
        ...f.recurrence.template,
        required: ["collaborators", "labels"],
      },
    })
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  await generateDueRecurrences(new Date("2026-01-01T09:30:00Z"));
  const [task] = await tasksOf(f.recurrence.id);
  expect(task?.pendingSetup).toEqual(["collaborators", "labels"]);
  const notifications = await db
    .select()
    .from(schema.notificationTable)
    .where(eq(schema.notificationTable.userId, f.user.id));
  expect(
    notifications.some(
      (item) =>
        item.type === "recurrence_pending_setup" &&
        item.resourceId === task?.id,
    ),
  ).toBe(true);
});

it("ignores paused recurrences and stops one that reached its end date", async () => {
  const paused = await fixture({ enabled: false });
  const ending = await fixture({ endsAt: new Date("2026-01-01T10:00:00Z") });
  await generateDueRecurrences(new Date("2026-01-01T09:30:00Z"));
  expect(await tasksOf(paused.recurrence.id)).toHaveLength(0);
  expect(await tasksOf(ending.recurrence.id)).toHaveLength(1);
  const [row] = await db
    .select()
    .from(schema.taskRecurrenceTable)
    .where(eq(schema.taskRecurrenceTable.id, ending.recurrence.id));
  expect(row?.enabled).toBe(false);
});

it("keeps the cursor and reports degraded when a task cannot be created", async () => {
  const f = await fixture();
  await db
    .update(schema.taskRecurrenceTable)
    .set({ template: { ...f.recurrence.template, userId: "gone" } })
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const outcome = await generateDueRecurrences(
    new Date("2026-01-01T09:30:00Z"),
  );
  expect(outcome.degraded).toBe(true);
  const [row] = await db
    .select()
    .from(schema.taskRecurrenceTable)
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  expect(row?.nextRunAt).toEqual(new Date("2026-01-01T09:00:00Z"));
});

async function parentTask(f: Awaited<ReturnType<typeof fixture>>) {
  const [parent] = await db
    .insert(schema.taskTable)
    .values({
      projectId: f.project.id,
      userId: f.user.id,
      isParentTask: true,
      title: "Monthly close",
      number: 900,
      status: "to-do",
    })
    .returning();
  return parent!;
}

it("creates parent tasks, and the subtasks listed under each", async () => {
  const f = await fixture();
  await generateDueRecurrences(new Date("2026-01-01T09:30:00Z"));
  const [task] = await tasksOf(f.recurrence.id);
  expect(task?.isParentTask).toBe(true);
  const children = await db
    .select()
    .from(schema.taskRelationTable)
    .where(eq(schema.taskRelationTable.sourceTaskId, task!.id));
  expect(children).toHaveLength(1);
});

it("creates subtasks of a fixed parent that take the parent's assignee", async () => {
  const f = await fixture();
  const parent = await parentTask(f);
  await db
    .update(schema.taskRecurrenceTable)
    .set({
      template: {
        ...f.recurrence.template,
        userId: null,
        parentTaskId: parent.id,
        subtasks: [],
      },
    })
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  await generateDueRecurrences(new Date("2026-01-01T09:30:00Z"));
  const [task] = await tasksOf(f.recurrence.id);
  expect(task).toMatchObject({ isParentTask: false, userId: f.user.id });
  const links = await db
    .select()
    .from(schema.taskRelationTable)
    .where(eq(schema.taskRelationTable.targetTaskId, task!.id));
  expect(links).toMatchObject([
    { sourceTaskId: parent.id, relationType: "subtask" },
  ]);
});

it("pauses a subtask recurrence whose parent was deleted", async () => {
  const f = await fixture();
  const parent = await parentTask(f);
  await db
    .update(schema.taskRecurrenceTable)
    .set({
      template: {
        ...f.recurrence.template,
        userId: null,
        parentTaskId: parent.id,
        subtasks: [],
      },
    })
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  await db.delete(schema.taskTable).where(eq(schema.taskTable.id, parent.id));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(
    await generateDueRecurrences(new Date("2026-01-01T09:30:00Z")),
  ).toEqual({ degraded: false });
  const [row] = await db
    .select()
    .from(schema.taskRecurrenceTable)
    .where(eq(schema.taskRecurrenceTable.id, f.recurrence.id));
  expect(row?.enabled).toBe(false);
  expect(await tasksOf(f.recurrence.id)).toHaveLength(0);
});
