import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vite-plus/test";
import { loadSources } from "./load-sources";
const mocks = vi.hoisted(() => ({ task: vi.fn(), labels: vi.fn() }));
vi.mock("@/fetchers/task/get-task", () => ({ default: mocks.task }));
vi.mock("@/fetchers/label/get-labels-by-task", () => ({
  default: mocks.labels,
}));

it("measures loading requests using a 1 ms simulated network delay", async () => {
  for (const count of [10, 100, 250, 500]) {
    let active = 0;
    let peak = 0;
    let requests = 0;
    const delay = async <T>(value: T) => {
      requests++;
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return value;
    };
    const task = (id: string) => ({
      id,
      projectId: "project",
      title: id,
      number: 1,
      description: "full",
      descriptionDeferred: false,
      status: "planned",
      priority: "medium",
      userId: "user",
      assigneeId: "user",
      assigneeName: "User",
      startDate: null,
      dueDate: null,
      parentTask: null,
      labels: [],
    });
    mocks.task.mockImplementation((id: string) => delay(task(id)));
    mocks.labels.mockImplementation(() => delay([]));
    const ids = Array.from({ length: count }, (_, index) => String(index));
    let start = performance.now();
    await Promise.all(
      ids.map((id) =>
        Promise.all([mocks.task(id), mocks.labels({ taskId: id })]),
      ),
    );
    const before = { requests, peak, ms: performance.now() - start };
    requests = 0;
    peak = 0;
    const client = new QueryClient();
    client.setQueryData(["tasks", "project"], {
      id: "project",
      columns: [],
      plannedTasks: ids.map((id) => task(id)),
      archivedTasks: [],
    });
    start = performance.now();
    await loadSources(client, "project", ids);
    const after = { requests, peak, ms: performance.now() - start };
    requests = 0;
    peak = 0;
    start = performance.now();
    await loadSources(new QueryClient(), "project", ids);
    const cold = { requests, peak, ms: performance.now() - start };
    expect(cold.requests).toBe(count * 2);
    expect(cold.peak).toBeLessThanOrEqual(8);
    expect(before.requests).toBe(count * 2);
    expect(after.requests).toBe(0);
    console.info(
      `BENCH ${count}: before ${before.requests} requests ${before.ms.toFixed(1)}ms peak ${before.peak}; after ${after.requests} requests ${after.ms.toFixed(1)}ms peak ${after.peak}; cold ${cold.requests} requests ${cold.ms.toFixed(1)}ms peak ${cold.peak}`,
    );
  }
});
