import { afterEach, expect, it, vi } from "vite-plus/test";
import bulkCreateTasks from "@/fetchers/task/bulk-create-tasks";
import bulkPatchTasks from "@/fetchers/task/bulk-patch-tasks";
import bulkCreateSubtasks from "@/fetchers/task/bulk-create-subtasks";
afterEach(() => vi.unstubAllGlobals());
it("sends dry runs without a key and preserves the execution key and payload", async () => {
  const calls: { body: string; key: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        body: String(init?.body),
        key: new Headers(init?.headers).get("idempotency-key"),
      });
      return Response.json({
        success: true,
        dryRun: calls.length === 1,
        tasks: [],
      });
    }),
  );
  const tasks = [
    {
      clientId: "one",
      title: "One",
      description: "",
      status: "todo",
      priority: "low" as const,
      userId: "alice",
    },
  ];
  await bulkCreateTasks({
    projectId: "project",
    body: { tasks, dryRun: true },
  });
  const execution = {
    projectId: "project",
    body: { tasks, dryRun: false as const },
    idempotencyKey: "key",
  };
  await bulkCreateTasks(execution);
  await bulkCreateTasks(execution);
  expect(JSON.parse(calls[0].body).dryRun).toBe(true);
  expect(calls[0].key).toBeNull();
  expect(JSON.parse(calls[1].body).dryRun).toBe(false);
  expect(calls[1].key).toBe("key");
  expect(calls[2]).toEqual(calls[1]);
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
