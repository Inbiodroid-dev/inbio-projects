import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { prepareBulkPatchTransaction } from "../../apps/api/src/task/controllers/bulk-patch-tasks";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const github = vi.hoisted(() => ({ close: vi.fn() }));
vi.mock("../../apps/api/src/plugins/github/services/close-task-issues", () => ({
  closeGitHubIssues: github.close,
}));

const cleanup: { workspaceId: string; userId: string }[] = [];
beforeEach(() => github.close.mockReset().mockResolvedValue(undefined));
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

async function fixture() {
  const { workspace, user } = await createWorkspaceMember();
  cleanup.push({ workspaceId: workspace.id, userId: user.id });
  const { project, columns } = await createProjectFixture({
    workspaceId: workspace.id,
  });
  const repository = async (repositoryId: number, projectId = project.id) => {
    const [row] = await db
      .insert(schema.integrationTable)
      .values({
        projectId,
        type: "github",
        isActive: true,
        repositoryId,
        config: JSON.stringify({
          repositoryOwner: "team",
          repositoryName: `repo-${repositoryId}`,
          repositoryId,
          installationId: 2,
          verifiedGithubAccountId: "3",
          verifiedByUserId: user.id,
        }),
      })
      .returning();
    return row!;
  };
  const [a, b] = [await repository(1), await repository(2)];
  const task = async (number: number, integrationId: string | null) => {
    const [row] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId: project.id,
        number,
        title: `task ${number}`,
        status: "to-do",
        columnId: columns.todo.id,
        position: number,
        userId: user.id,
        integrationId,
      })
      .returning();
    if (integrationId)
      await db.insert(schema.externalLinkTable).values({
        taskId: row!.id,
        integrationId,
        resourceType: "issue",
        externalId: String(number),
        url: `https://github.test/${number}`,
      });
    return row!;
  };
  return { workspace, user, project, repository, a: a!, b: b!, task };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const run = (
  f: Fixture,
  tasks: { taskId: string; changes: { integrationId: string | null } }[],
  dryRun = false,
) =>
  prepareBulkPatchTransaction({
    projectId: f.project.id,
    currentUserId: f.user.id,
    idempotencyKey: randomUUID(),
    body: { tasks, dryRun },
  });
const stored = async (id: string) =>
  (await db.query.taskTable.findFirst({
    where: eq(schema.taskTable.id, id),
  }))!.integrationId;
const links = (taskId: string) =>
  db
    .select()
    .from(schema.externalLinkTable)
    .where(eq(schema.externalLinkTable.taskId, taskId));

it("moves tasks between repositories and out of GitHub, closing their old issues", async () => {
  const f = await fixture();
  const moved = await f.task(1, f.a.id);
  const removed = await f.task(2, f.a.id);
  const added = await f.task(3, null);
  const outcome = await run(f, [
    { taskId: moved.id, changes: { integrationId: f.b.id } },
    { taskId: removed.id, changes: { integrationId: null } },
    { taskId: added.id, changes: { integrationId: f.a.id } },
  ]);
  expect(outcome.result.updatedCount).toBe(3);
  expect(await stored(moved.id)).toBe(f.b.id);
  expect(await stored(removed.id)).toBeNull();
  expect(await stored(added.id)).toBe(f.a.id);
  expect(await links(moved.id)).toEqual([]);
  expect(await links(removed.id)).toEqual([]);
  expect(github.close).toHaveBeenCalledTimes(2);
  expect(github.close).toHaveBeenCalledWith(expect.any(String), ["1"]);
  expect(github.close).toHaveBeenCalledWith(expect.any(String), ["2"]);
});

it("changes nothing on a dry run", async () => {
  const f = await fixture();
  const task = await f.task(1, f.a.id);
  const outcome = await run(
    f,
    [{ taskId: task.id, changes: { integrationId: null } }],
    true,
  );
  expect(outcome.result.updatedCount).toBe(1);
  expect(await stored(task.id)).toBe(f.a.id);
  expect(await links(task.id)).toHaveLength(1);
  expect(github.close).not.toHaveBeenCalled();
});

it("rejects a repository that belongs to another project", async () => {
  const f = await fixture();
  const { project: other } = await createProjectFixture({
    workspaceId: f.workspace.id,
  });
  const foreign = await f.repository(3, other.id);
  const task = await f.task(1, f.a.id);
  await expect(
    run(f, [{ taskId: task.id, changes: { integrationId: foreign.id } }]),
  ).rejects.toMatchObject({ status: 400 });
  expect(await stored(task.id)).toBe(f.a.id);
});

it("leaves every task unchanged when GitHub cannot close an issue", async () => {
  const f = await fixture();
  const first = await f.task(1, f.a.id);
  const second = await f.task(2, f.a.id);
  github.close
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("GitHub down"));
  await expect(
    run(f, [
      { taskId: first.id, changes: { integrationId: f.b.id } },
      { taskId: second.id, changes: { integrationId: f.b.id } },
    ]),
  ).rejects.toMatchObject({ status: 502 });
  expect(await stored(first.id)).toBe(f.a.id);
  expect(await stored(second.id)).toBe(f.a.id);
  expect(await links(first.id)).toHaveLength(1);
  expect(await links(second.id)).toHaveLength(1);
});

it("does not touch GitHub when the repository is already the task's", async () => {
  const f = await fixture();
  const task = await f.task(1, f.a.id);
  const outcome = await run(f, [
    { taskId: task.id, changes: { integrationId: f.a.id } },
  ]);
  expect(outcome.result.updatedCount).toBe(0);
  expect(github.close).not.toHaveBeenCalled();
  expect(await links(task.id)).toHaveLength(1);
});
