import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import BulkCreateDialog from "./bulk-create-dialog";
import bulkPatchTasks from "@/fetchers/task/bulk-patch-tasks";
import bulkCreateSubtasks from "@/fetchers/task/bulk-create-subtasks";
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace" } }),
}));
vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => ({
    data: [{ slug: "todo", name: "Todo", isFinal: false }],
    isFetching: false,
  }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({
    data: [
      { id: "alice", name: "Alice", image: null },
      { id: "bob", name: "Bob", image: null },
    ],
  }),
}));
vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  default: () => ({ data: [{ id: "label", name: "Label", taskId: null }] }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({ default: () => ({ data: [] }) }),
);
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, options?: { number?: number }) =>
      options?.number ? `${key} ${options.number}` : key,
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("sends a keyless dry run and retries an uncertain execution with the same request", async () => {
  const calls: { body: string; key: string | null }[] = [];
  const fetchMock = vi.fn(
    async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = String(init?.body);
      const key = new Headers(init?.headers).get("idempotency-key");
      calls.push({ body, key });
      const request = JSON.parse(body) as {
        dryRun: boolean;
        tasks: { clientId: string }[];
      };
      if (request.dryRun)
        return Response.json({
          success: true,
          dryRun: true,
          validatedCount: 3,
          tasks: request.tasks.map(({ clientId }) => ({
            clientId,
            valid: true,
          })),
        });
      if (calls.length === 2) throw new Error("connection lost");
      return Response.json({
        success: true,
        dryRun: false,
        createdCount: 3,
        tasks: request.tasks.map(({ clientId }, index) => ({
          clientId,
          taskId: `id-${index}`,
          number: index + 1,
        })),
      });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <BulkCreateDialog projectId="project" onClose={() => {}} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("common:bulkCreate.titleRow 1"), {
    target: { value: "One" },
  });
  fireEvent.change(screen.getByLabelText(/common:bulkCreate.assignee/), {
    target: { value: "alice" },
  });
  fireEvent.click(screen.getByLabelText("common:bulkCreate.duplicateRow 1"));
  fireEvent.click(screen.getByLabelText("common:bulkCreate.duplicateRow 2"));
  fireEvent.click(screen.getByText("common:bulkCreate.validate"));
  await screen.findByText("common:bulkCreate.confirm");
  expect(calls[0].key).toBeNull();
  expect(JSON.parse(calls[0].body)).toMatchObject({
    dryRun: true,
    tasks: [{ title: "One" }, { title: "One" }, { title: "One" }],
  });
  fireEvent.click(screen.getByText("common:bulkCreate.confirm"));
  await screen.findByText("common:bulkCreate.retry");
  expect(JSON.parse(calls[1].body)).toMatchObject({ dryRun: false });
  expect(calls[1].key).toBeTruthy();
  fireEvent.click(screen.getByText("common:bulkCreate.retry"));
  await waitFor(() => expect(calls).toHaveLength(3));
  expect(calls[2]).toEqual(calls[1]);
  await screen.findByText("common:bulkCreate.created");
  client.clear();
});

it("preserves execution keys for the other bulk endpoints", async () => {
  const seen: { key: string | null; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      seen.push({
        key: new Headers(init?.headers).get("idempotency-key"),
        body: JSON.parse(String(init?.body)),
      });
      return Response.json({ success: true, dryRun: false, tasks: [] });
    }),
  );
  await bulkPatchTasks({
    projectId: "project",
    idempotencyKey: "patch-key",
    body: {
      dryRun: false,
      tasks: [{ taskId: "task", changes: { title: "Changed" } }],
    },
  });
  await bulkCreateSubtasks({
    projectId: "project",
    taskId: "parent",
    idempotencyKey: "subtask-key",
    body: {
      dryRun: false,
      tasks: [
        {
          clientId: "child",
          title: "Child",
          description: "",
          status: "todo",
          priority: "low",
        },
      ],
    },
  });
  expect(seen.map(({ key }) => key)).toEqual(["patch-key", "subtask-key"]);
  expect(
    seen.every(({ body }) => (body as { dryRun: boolean }).dryRun === false),
  ).toBe(true);
});
