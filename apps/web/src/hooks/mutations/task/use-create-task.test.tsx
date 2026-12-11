import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import useCreateTask from "./use-create-task";
vi.mock("@/fetchers/task/create-task", () => ({
  default: vi.fn(async () => ({ id: "child" })),
}));
vi.mock("@/lib/analytics/activation", () => ({ trackFirstTask: vi.fn() }));
afterEach(cleanup);
it("refreshes the parent and its relations after creating a subtask", async () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  for (const key of [
    ["task", "parent"],
    ["task-relations", "parent"],
    ["tasks", "project"],
  ])
    client.setQueryData(
      key,
      key[0] === "tasks"
        ? { columns: [], plannedTasks: [], archivedTasks: [] }
        : {},
    );
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(useCreateTask, { wrapper });
  await act(async () => {
    await result.current.mutateAsync({
      projectId: "project",
      parentTaskId: "parent",
      title: "Child",
      description: "",
      status: "planned",
      priority: "no-priority",
    });
  });
  for (const key of [
    ["task", "parent"],
    ["task-relations", "parent"],
    ["tasks", "project"],
  ])
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  client.clear();
});
