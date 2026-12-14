import { describe, expect, it, vi } from "vite-plus/test";
import { makeDraft } from "./create-task-batch";
import type { CreatedTask } from "./create-task-types";
import {
  filledDrafts,
  SubtaskSubmitError,
  submitSubtaskDrafts,
} from "./submit-subtask-drafts";

const tasks: CreatedTask[] = ["a", "b", "c"].map((id, index) => ({
  id,
  number: index + 1,
  projectId: "p1",
  title: `Task ${id}`,
  assigneeId: "owner",
  collaborators: [{ id: "keep", name: "Keep", image: null }],
}));

const draft = (title: string, collaboratorIds: string[] = []) => ({
  ...makeDraft([]),
  title,
  collaboratorIds,
});

function run(
  createSubtasks: unknown,
  draftsByTask: Map<string, ReturnType<typeof draft>[]>,
  keys = new Map(),
) {
  const done: string[] = [];
  const promise = submitSubtaskDrafts({
    projectId: "p1",
    status: "to-do",
    tasks,
    draftsByTask,
    createSubtasks: createSubtasks as Parameters<
      typeof submitSubtaskDrafts
    >[0]["createSubtasks"],
    idempotencyKeys: keys,
    onTaskDone: (task) => done.push(task.id),
  });
  return { promise, done };
}

describe("filledDrafts", () => {
  it("drops blank forms", () => {
    expect(
      filledDrafts([draft(" "), draft("Real")]).map((d) => d.title),
    ).toEqual(["Real"]);
    expect(filledDrafts(undefined)).toEqual([]);
  });
});

describe("submitSubtaskDrafts", () => {
  it("checks every task first, then creates only those with subtasks", async () => {
    const create = vi.fn().mockResolvedValue({});
    const { promise, done } = run(
      create,
      new Map([
        ["a", [draft("One"), draft("Two")]],
        ["b", [draft("")]],
        ["c", [draft("Three")]],
      ]),
    );

    expect(await promise).toBe(3);
    const calls = create.mock.calls.map(([call]) => [
      call.taskId,
      call.body.dryRun,
    ]);
    expect(calls).toEqual([
      ["a", true],
      ["c", true],
      ["a", false],
      ["c", false],
    ]);
    expect(done).toEqual(["a", "c"]);
    expect(create.mock.calls[2][0].idempotencyKey).toBeTruthy();
    expect(create.mock.calls[0][0].idempotencyKey).toBeUndefined();
  });

  it("inherits the assignee and keeps only the parent's collaborators", async () => {
    const create = vi.fn().mockResolvedValue({});
    await run(create, new Map([["a", [draft("One", ["keep", "stranger"])]]]))
      .promise;
    const sent = create.mock.calls[0][0].body.tasks[0];
    expect(sent.collaboratorIds).toEqual(["keep"]);
    expect(sent.status).toBe("to-do");
    expect(sent).not.toHaveProperty("userId");
  });

  it("creates nothing when the check fails for one task", async () => {
    const create = vi.fn(async ({ taskId, body }) => {
      if (taskId === "c" && body.dryRun) throw new Error("title too long");
      return {};
    });
    const { promise, done } = run(
      create,
      new Map([
        ["a", [draft("One")]],
        ["c", [draft("Three")]],
      ]),
    );

    await expect(promise).rejects.toBeInstanceOf(SubtaskSubmitError);
    await expect(promise).rejects.toMatchObject({
      task: tasks[2],
      message: "title too long",
    });
    expect(create.mock.calls.every(([call]) => call.body.dryRun)).toBe(true);
    expect(done).toEqual([]);
  });

  it("reports finished tasks and reuses the key on retry", async () => {
    const keys = new Map();
    const create = vi.fn(async ({ taskId, body }) => {
      if (taskId === "c" && !body.dryRun) throw new Error("network");
      return {};
    });
    const drafts = new Map([
      ["a", [draft("One")]],
      ["c", [draft("Three")]],
    ]);
    const first = run(create, drafts, keys);
    await expect(first.promise).rejects.toMatchObject({ task: tasks[2] });
    expect(first.done).toEqual(["a"]);

    const failedKey = keys.get("c").key;
    create.mockClear().mockResolvedValue({});
    await run(create, new Map([["c", drafts.get("c")!]]), keys).promise;
    const executed = create.mock.calls.find(([call]) => !call.body.dryRun);
    expect(executed?.[0].idempotencyKey).toBe(failedKey);
  });
});
