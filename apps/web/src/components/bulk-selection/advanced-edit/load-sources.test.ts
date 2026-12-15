import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { loadSources } from "./load-sources";

const mocks = vi.hoisted(() => ({ task: vi.fn(), labels: vi.fn() }));
vi.mock("@/fetchers/task/get-task", () => ({ default: mocks.task }));
vi.mock("@/fetchers/label/get-labels-by-task", () => ({
  default: mocks.labels,
}));
const task = (id: string) => ({
  id,
  projectId: "project",
  title: id,
  number: 1,
  description: "complete" as string | null,
  descriptionDeferred: false,
  status: "planned",
  priority: "medium",
  userId: "user",
  assigneeId: "user",
  assigneeName: "User",
  startDate: null,
  dueDate: null,
  parentTask: null,
  labels: [{ id: "label", name: "Label", color: "red" }],
});
function board(client: QueryClient, tasks: ReturnType<typeof task>[]) {
  client.setQueryData(["tasks", "project"], {
    id: "project",
    columns: [],
    plannedTasks: tasks,
    archivedTasks: [],
  });
}
beforeEach(() => {
  mocks.task.mockReset().mockImplementation(async (id: string) => task(id));
  mocks.labels.mockReset().mockResolvedValue([]);
});
describe("advanced edit loading", () => {
  it("reuses a fresh complete board for detail and labels", async () => {
    const client = new QueryClient();
    board(client, [task("one"), task("two")]);
    const sources = await loadSources(client, "project", ["one", "two"]);
    expect(sources[0].task.description).toBe("complete");
    expect(sources[0].labels[0].name).toBe("Label");
    expect(mocks.task).not.toHaveBeenCalled();
    expect(mocks.labels).not.toHaveBeenCalled();
  });
  it("reads each task's repository from its detail, since the board omits it", async () => {
    const client = new QueryClient();
    board(client, [task("one"), task("two")]);
    mocks.task.mockImplementation(async (id: string) => ({
      ...task(id),
      integrationId: "repo",
    }));
    const sources = await loadSources(
      client,
      "project",
      ["one", "two"],
      undefined,
      true,
    );
    expect(mocks.task).toHaveBeenCalledTimes(2);
    expect(sources.map((source) => source.task.integrationId)).toEqual([
      "repo",
      "repo",
    ]);
    expect(mocks.labels).not.toHaveBeenCalled();
  });
  it("reuses a board task that carries its repository", async () => {
    const client = new QueryClient();
    board(client, [{ ...task("one"), integrationId: null } as never]);
    await loadSources(client, "project", ["one"], undefined, true);
    expect(mocks.task).not.toHaveBeenCalled();
  });
  it("loads deferred descriptions while retaining board labels", async () => {
    const client = new QueryClient();
    board(client, [
      { ...task("one"), description: null, descriptionDeferred: true },
    ]);
    const sources = await loadSources(client, "project", ["one"]);
    expect(sources[0].task.description).toBe("complete");
    expect(sources[0].labels[0].name).toBe("Label");
    expect(mocks.task).toHaveBeenCalledTimes(1);
    expect(mocks.labels).not.toHaveBeenCalled();
  });
  it("uses recent complete task and label queries without a board", async () => {
    const client = new QueryClient();
    client.setQueryData(["task", "one"], task("one"));
    client.setQueryData(["labels", "one"], [{ name: "Cached" }]);
    const sources = await loadSources(client, "project", ["one"]);
    expect(sources[0].labels[0].name).toBe("Cached");
    expect(mocks.task).not.toHaveBeenCalled();
    expect(mocks.labels).not.toHaveBeenCalled();
  });
  it("refetches incomplete task details even if their cache entry is recent", async () => {
    const client = new QueryClient();
    client.setQueryData(["task", "one"], {
      ...task("one"),
      description: null,
      descriptionDeferred: true,
    });
    client.setQueryData(["labels", "one"], []);
    const sources = await loadSources(client, "project", ["one"]);
    expect(sources[0].task.description).toBe("complete");
    expect(mocks.task).toHaveBeenCalledTimes(1);
    expect(mocks.labels).not.toHaveBeenCalled();
  });
  it("refetches expired board snapshots", async () => {
    const client = new QueryClient();
    client.setQueryData(
      ["tasks", "project"],
      {
        id: "project",
        columns: [],
        plannedTasks: [task("one")],
        archivedTasks: [],
      },
      { updatedAt: Date.now() - 31_000 },
    );
    await loadSources(client, "project", ["one"]);
    expect(mocks.task).toHaveBeenCalledTimes(1);
    expect(mocks.labels).toHaveBeenCalledTimes(1);
  });
  it("does not reuse invalidated data", async () => {
    const client = new QueryClient();
    board(client, [task("one")]);
    client.setQueryData(["task", "one"], task("one"));
    client.setQueryData(["labels", "one"], []);
    await client.invalidateQueries({ queryKey: ["task", "one"] });
    await client.invalidateQueries({ queryKey: ["labels", "one"] });
    await loadSources(client, "project", ["one"]);
    expect(mocks.task).toHaveBeenCalledTimes(1);
    expect(mocks.labels).toHaveBeenCalledTimes(1);
  });
  it("bounds concurrent requests when the board is unavailable", async () => {
    let active = 0;
    let maximum = 0;
    const delay = async <T>(value: T) => {
      active++;
      maximum = Math.max(maximum, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return value;
    };
    mocks.task.mockImplementation((id: string) => delay(task(id)));
    mocks.labels.mockImplementation(() => delay([]));
    await loadSources(
      new QueryClient(),
      "project",
      Array.from({ length: 30 }, (_, i) => String(i)),
    );
    expect(mocks.task).toHaveBeenCalledTimes(30);
    expect(mocks.labels).toHaveBeenCalledTimes(30);
    expect(maximum).toBeLessThanOrEqual(8);
  });
});
