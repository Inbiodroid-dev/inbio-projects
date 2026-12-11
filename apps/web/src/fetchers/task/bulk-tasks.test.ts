import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { HttpError } from "@/lib/http-error";
import bulkCreateSubtasks from "./bulk-create-subtasks";
import bulkCreateTasks from "./bulk-create-tasks";
import bulkPatchTasks from "./bulk-patch-tasks";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  patch: vi.fn(),
  subtasks: vi.fn(),
}));
vi.mock("@kaneo/libs", () => ({
  client: {
    task: {
      bulk: { ":projectId": { $post: mocks.post, $patch: mocks.patch } },
      ":taskId": { subtasks: { bulk: { $post: mocks.subtasks } } },
    },
  },
}));

const parent = {
  clientId: "parent",
  title: "Parent",
  description: "",
  status: "to-do",
  priority: "high" as const,
  userId: "user",
  labelIds: ["label"],
  customFields: [{ fieldId: "field", value: "value" }],
};
const child = {
  clientId: "child",
  title: "Child",
  description: "",
  status: "to-do",
  priority: "medium" as const,
  parent: { clientId: "parent" },
};

describe("bulk task fetchers", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.post.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, dryRun: false }),
    });
    mocks.subtasks.mockResolvedValue({
      ok: true,
      json: async () => ({ dryRun: false }),
    });
    mocks.patch.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, dryRun: false }),
    });
  });
  it("sends parents, children, labels and custom fields with the execution key unchanged", async () => {
    const body = { tasks: [parent, child], dryRun: false as const };
    await bulkCreateTasks({
      projectId: "project",
      body,
      idempotencyKey: "retry-key",
    });
    await bulkCreateTasks({
      projectId: "project",
      body,
      idempotencyKey: "retry-key",
    });
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(mocks.post).toHaveBeenCalledWith({
      param: { projectId: "project" },
      json: body,
      header: { "idempotency-key": "retry-key" },
    });
  });
  it("sends a dry run without an idempotency key", async () => {
    const body = { tasks: [parent], dryRun: true as const };
    await bulkCreateTasks({ projectId: "project", body });
    expect(mocks.post).toHaveBeenCalledWith({
      param: { projectId: "project" },
      json: body,
      header: {},
    });
  });
  it("preserves heterogeneous changes, omitted fields and nullable dates", async () => {
    const body = {
      dryRun: true as const,
      tasks: [
        {
          taskId: "one",
          changes: { dueDate: null, labels: { add: ["new"], remove: ["old"] } },
        },
        {
          taskId: "two",
          changes: {
            userId: "user",
            customFields: [{ fieldId: "field", value: "x" }],
          },
        },
      ],
    };
    await bulkPatchTasks({ projectId: "project", body });
    expect(mocks.patch).toHaveBeenCalledWith({
      param: { projectId: "project" },
      json: body,
      header: {},
    });
  });
  it("rejects empty execution keys before sending", async () => {
    await expect(
      bulkPatchTasks({
        projectId: "project",
        body: { tasks: [{ taskId: "one", changes: { title: "x" } }] },
        idempotencyKey: " ",
      }),
    ).rejects.toThrow("idempotency key");
    expect(mocks.patch).not.toHaveBeenCalled();
  });
  it("sends collaborators in bulk creation", async () => {
    const body = {
      dryRun: true as const,
      tasks: [{ ...parent, collaboratorIds: ["helper"] }],
    };
    await bulkCreateTasks({ projectId: "project", body });
    expect(mocks.post).toHaveBeenCalledWith({
      param: { projectId: "project" },
      json: body,
      header: {},
    });
  });
  it("sends subtasks and preserves dry run and execution keys", async () => {
    const tasks = [{ ...parent, collaboratorIds: ["helper"] }];
    await bulkCreateSubtasks({
      projectId: "project",
      taskId: "parent",
      body: { tasks, dryRun: true },
    });
    expect(mocks.subtasks).toHaveBeenLastCalledWith({
      param: { taskId: "parent" },
      json: { tasks, dryRun: true },
      header: {},
    });
    await bulkCreateSubtasks({
      projectId: "project",
      taskId: "parent",
      body: { tasks },
      idempotencyKey: "key",
    });
    expect(mocks.subtasks).toHaveBeenLastCalledWith({
      param: { taskId: "parent" },
      json: { tasks },
      header: { "idempotency-key": "key" },
    });
    await expect(
      bulkCreateSubtasks({
        projectId: "project",
        taskId: "parent",
        body: { tasks },
        idempotencyKey: " ",
      }),
    ).rejects.toThrow("idempotency key");
    expect(mocks.subtasks).toHaveBeenCalledTimes(2);
  });
  it("preserves subtask API errors", async () => {
    mocks.subtasks.mockResolvedValue(
      new Response(JSON.stringify({ message: "Conflict" }), { status: 409 }),
    );
    await expect(
      bulkCreateSubtasks({
        projectId: "project",
        taskId: "parent",
        body: { tasks: [parent], dryRun: true },
      }),
    ).rejects.toMatchObject({
      name: "HttpError",
      status: 409,
      message: "Conflict",
    });
  });
  it("sends the idempotency key for a real heterogeneous update", async () => {
    const body = { tasks: [{ taskId: "one", changes: { title: "Updated" } }] };
    await bulkPatchTasks({
      projectId: "project",
      body,
      idempotencyKey: "patch-key",
    });
    expect(mocks.patch).toHaveBeenCalledWith({
      param: { projectId: "project" },
      json: body,
      header: { "idempotency-key": "patch-key" },
    });
  });
  it("preserves API error details", async () => {
    mocks.patch.mockResolvedValue(
      new Response(
        JSON.stringify({ message: "Forbidden", code: "FORBIDDEN" }),
        { status: 403 },
      ),
    );
    await expect(
      bulkPatchTasks({
        projectId: "project",
        body: {
          dryRun: true,
          tasks: [{ taskId: "one", changes: { title: "x" } }],
        },
      }),
    ).rejects.toMatchObject({
      name: "HttpError",
      status: 403,
      message: "Forbidden",
    } satisfies Partial<HttpError>);
  });
});
