import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import useBulkCreateSubtasks from "./use-bulk-create-subtasks";
import useBulkCreateTasks from "./use-bulk-create-tasks";
import useBulkPatchTasks from "./use-bulk-patch-tasks";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  patch: vi.fn(),
  subtasks: vi.fn(),
}));
vi.mock("@/fetchers/task/bulk-create-subtasks", () => ({
  default: mocks.subtasks,
}));
vi.mock("@/fetchers/task/bulk-create-tasks", () => ({ default: mocks.create }));
vi.mock("@/fetchers/task/bulk-patch-tasks", () => ({ default: mocks.patch }));
const createBody = {
  tasks: [
    {
      clientId: "child",
      title: "Child",
      description: "",
      status: "to-do",
      priority: "medium" as const,
      parent: { taskId: "parent" },
      labelIds: ["label"],
    },
  ],
};
const patchBody = {
  tasks: [
    {
      taskId: "parent",
      changes: {
        userId: "user",
        labels: { add: ["label"] },
        customFields: [{ fieldId: "field", value: "x" }],
      },
    },
  ],
};
const keys = [
  ["tasks", "project"],
  ["tasks", "other"],
  ["task", "parent"],
  ["task", "child"],
  ["task-relations", "parent"],
  ["projects"],
  ["assigned-tasks", "workspace"],
  ["workspace-activity", "workspace"],
  ["activities", "child"],
  ["labels", "child"],
  ["custom-field-values", "project"],
  ["custom-field-values", "parent"],
  ["custom-field-filter-values", "project"],
];
function setup() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  for (const key of keys) client.setQueryData(key, {});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}
afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());
describe("bulk task cache invalidation", () => {
  it.each(["create", "patch"] as const)(
    "does not invalidate on %s dry run or failure",
    async (operation) => {
      const { client, wrapper } = setup();
      const mock = operation === "create" ? mocks.create : mocks.patch;
      mock
        .mockResolvedValueOnce({ dryRun: true })
        .mockRejectedValueOnce(new Error("failed"));
      const { result } = renderHook(
        () => ({
          create: useBulkCreateTasks(),
          patch: useBulkPatchTasks(),
        }),
        { wrapper },
      );
      const run = () =>
        operation === "create"
          ? result.current.create.mutateAsync({
              projectId: "project",
              body: { ...createBody, dryRun: true as const },
            })
          : result.current.patch.mutateAsync({
              projectId: "project",
              body: { ...patchBody, dryRun: true as const },
            });
      await act(async () => {
        await run();
      });
      await act(async () => {
        await expect(run()).rejects.toThrow("failed");
      });
      for (const key of keys)
        expect(client.getQueryState(key)?.isInvalidated).toBe(false);
      client.clear();
    },
  );
  it("invalidates only after successful subtask execution", async () => {
    const { client, wrapper } = setup();
    mocks.subtasks
      .mockResolvedValueOnce({ dryRun: true })
      .mockRejectedValueOnce(new Error("failed"))
      .mockResolvedValueOnce({ dryRun: false });
    const { result } = renderHook(useBulkCreateSubtasks, { wrapper });
    const tasks = [
      {
        clientId: "child",
        title: "Child",
        description: "",
        status: "to-do",
        priority: "medium" as const,
        labelIds: ["label"],
      },
    ];
    await act(async () => {
      await result.current.mutateAsync({
        projectId: "project",
        taskId: "parent",
        body: { tasks, dryRun: true },
      });
    });
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          projectId: "project",
          taskId: "parent",
          body: { tasks },
          idempotencyKey: "key",
        }),
      ).rejects.toThrow("failed");
    });
    for (const key of keys)
      expect(client.getQueryState(key)?.isInvalidated).toBe(false);
    await act(async () => {
      await result.current.mutateAsync({
        projectId: "project",
        taskId: "parent",
        body: { tasks },
        idempotencyKey: "key",
      });
    });
    for (const key of [
      ["tasks", "project"],
      ["task", "parent"],
      ["task-relations", "parent"],
      ["projects"],
      ["assigned-tasks", "workspace"],
      ["workspace-activity", "workspace"],
      ["labels", "child"],
      ["custom-field-values", "project"],
      ["custom-field-filter-values", "project"],
    ])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(["tasks", "other"])?.isInvalidated).toBe(false);
    client.clear();
  });
  it("invalidates the created project's board and existing parent relations", async () => {
    const { client, wrapper } = setup();
    mocks.create.mockResolvedValue({ dryRun: false });
    const { result } = renderHook(useBulkCreateTasks, { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        projectId: "project",
        body: createBody,
        idempotencyKey: "key",
      });
    });
    for (const key of [
      ["tasks", "project"],
      ["task", "parent"],
      ["task-relations", "parent"],
      ["labels", "child"],
      ["custom-field-values", "project"],
    ])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(["tasks", "other"])?.isInvalidated).toBe(false);
    client.clear();
  });
  it("refreshes potentially cascaded tasks in other projects after reassignment", async () => {
    const { client, wrapper } = setup();
    mocks.patch.mockResolvedValue({ dryRun: false });
    const { result } = renderHook(useBulkPatchTasks, { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        projectId: "project",
        body: patchBody,
        idempotencyKey: "key",
      });
    });
    for (const key of keys)
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    client.clear();
  });
});
