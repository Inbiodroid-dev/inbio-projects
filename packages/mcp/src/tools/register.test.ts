import { describe, expect, it, vi } from "vite-plus/test";
import { registerTools } from "./register.js";

type RegisteredTool = {
  name: string;
  config: {
    inputSchema?: {
      parse: (args: unknown) => unknown;
      safeParse?: (args: unknown) => { success: boolean };
    };
  };
  handler: (args: Record<string, unknown>) => Promise<{
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  }>;
};

function createServerMock() {
  const tools = new Map<string, RegisteredTool>();

  return {
    server: {
      registerTool: vi.fn(
        (
          name: string,
          config: RegisteredTool["config"],
          handler: RegisteredTool["handler"],
        ) => {
          tools.set(name, { name, config, handler });
        },
      ),
    },
    tools,
  };
}

describe("registerTools", () => {
  it("registers the MCP tools", () => {
    const { server } = createServerMock();
    const client = { json: vi.fn() };

    registerTools(server as never, { client: client as never });

    expect(server.registerTool).toHaveBeenCalled();
    expect(server.registerTool).toHaveBeenCalledWith(
      "whoami",
      expect.any(Object),
      expect.any(Function),
    );
    expect(server.registerTool).toHaveBeenCalledWith(
      "update_task",
      expect.any(Object),
      expect.any(Function),
    );
    expect(server.registerTool).toHaveBeenCalledWith(
      "create_task_resource",
      expect.any(Object),
      expect.any(Function),
    );
    expect(server.registerTool).toHaveBeenCalledWith(
      "list_task_resources",
      expect.any(Object),
      expect.any(Function),
    );
    expect(server.registerTool).toHaveBeenCalledWith(
      "delete_task_resource",
      expect.any(Object),
      expect.any(Function),
    );
  });

  it("creates a task resource with the expected body", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({ id: "resource-1" }) };

    registerTools(server as never, { client: client as never });

    await tools.get("create_task_resource")?.handler({
      taskId: "task-1",
      url: "https://example.com/docs",
      title: "Docs",
    });

    expect(client.json).toHaveBeenCalledWith("/api/external-link/task/task-1", {
      method: "POST",
      body: JSON.stringify({
        url: "https://example.com/docs",
        title: "Docs",
      }),
    });
  });

  it("lists and deletes task resources", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue([]) };

    registerTools(server as never, { client: client as never });

    await tools.get("list_task_resources")?.handler({ taskId: "task-1" });
    await tools.get("delete_task_resource")?.handler({
      taskId: "task-1",
      resourceId: "resource-1",
    });

    expect(client.json).toHaveBeenNthCalledWith(
      1,
      "/api/external-link/task/task-1",
      { method: "GET" },
    );
    expect(client.json).toHaveBeenNthCalledWith(
      2,
      "/api/external-link/task/task-1/resource-1",
      { method: "DELETE" },
    );
  });

  it("rejects non-http task resource URLs", () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn() };

    registerTools(server as never, { client: client as never });

    const schema = tools.get("create_task_resource")?.config.inputSchema;
    expect(() =>
      schema?.parse({ taskId: "task-1", url: "ftp://example.com" }),
    ).toThrow();
  });

  it("uses the API-key current-user endpoint for whoami", async () => {
    const { server, tools } = createServerMock();
    const client = {
      usingApiKey: true,
      json: vi.fn().mockResolvedValue({
        id: "user-1",
        name: "Mohiuddin",
      }),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("whoami")?.handler({});

    expect(client.json).toHaveBeenCalledWith("/api/user/me", {
      method: "GET",
    });
    expect(result?.isError).toBe(false);
    expect(result?.content).toEqual([
      {
        type: "text",
        text: JSON.stringify({ id: "user-1", name: "Mohiuddin" }, null, 2),
      },
    ]);
  });

  it("uses the session endpoint for whoami with device authentication", async () => {
    const { server, tools } = createServerMock();
    const client = {
      usingApiKey: false,
      json: vi.fn().mockResolvedValue({
        user: { id: "user-1" },
        session: { id: "session-1" },
      }),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("whoami")?.handler({});

    expect(client.json).toHaveBeenCalledWith("/api/auth/get-session", {
      method: "GET",
    });
    expect(result?.isError).toBe(false);
    expect(result?.content).toEqual([
      {
        type: "text",
        text: JSON.stringify(
          { user: { id: "user-1" }, session: { id: "session-1" } },
          null,
          2,
        ),
      },
    ]);
  });

  it("builds the expected query string for list_tasks", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockResolvedValue([{ id: "task-1" }]),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("list_tasks")?.handler({
      projectId: "project 1",
      status: "open",
      customFieldId: "field/1",
      customFieldValue: "Marzo & Abril",
      page: 2,
      relatedPage: 3,
      sortOrder: "desc",
    });

    expect(client.json).toHaveBeenCalledWith(
      "/api/task/tasks/project%201?customFieldId=field%2F1&customFieldValue=Marzo+%26+Abril&status=open&page=2&relatedPage=3&sortOrder=desc",
      { method: "GET" },
    );
    expect(result).toEqual({
      content: [
        {
          type: "text",
          text: JSON.stringify([{ id: "task-1" }], null, 2),
        },
      ],
      isError: false,
    });
  });

  it("creates, lists and moves a backlog task using existing API routes", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({ id: "task-1" }) };
    registerTools(server as never, { client: client as never });

    const create = tools.get("create_task")!;
    const input = {
      projectId: "project-1",
      title: "Plan",
      description: "",
      priority: "low",
      status: "planned",
      userId: "user-1",
      dueDate: "2026-12-30T00:00:00Z",
    };
    expect(create.config.inputSchema?.parse(input)).toBeDefined();
    await create.handler(input);
    await tools
      .get("list_tasks")!
      .handler({ projectId: "project-1", status: "planned" });
    await tools
      .get("update_task")!
      .handler({ taskId: "task-1", status: "to-do" });
    await tools
      .get("update_task")!
      .handler({ taskId: "task-1", status: "planned" });

    expect(client.json).toHaveBeenNthCalledWith(1, "/api/task/project-1", {
      method: "POST",
      body: JSON.stringify({
        title: "Plan",
        description: "",
        priority: "low",
        status: "planned",
        isParentTask: true,
        dueDate: input.dueDate,
        userId: "user-1",
      }),
    });
    expect(client.json).toHaveBeenNthCalledWith(
      2,
      "/api/task/tasks/project-1?status=planned",
      { method: "GET" },
    );
    expect(client.json).toHaveBeenNthCalledWith(3, "/api/task/status/task-1", {
      method: "PUT",
      body: JSON.stringify({ status: "to-do" }),
    });
    expect(client.json).toHaveBeenNthCalledWith(4, "/api/task/status/task-1", {
      method: "PUT",
      body: JSON.stringify({ status: "planned" }),
    });
  });

  it("gets one task by ticket ID with an optional workspace", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockResolvedValue({ id: "task-1", number: 12 }),
    };
    registerTools(server as never, { client: client as never });

    const tool = tools.get("get_task_by_ticket_id");
    expect(tool).toBeDefined();
    await tool?.handler({ ticketId: "KAN-12" });
    await tool?.handler({ ticketId: "KAN-12", workspaceId: "workspace 1" });
    await tool?.handler({ ticketId: "KAN-12", projectId: "project 1" });

    expect(client.json).toHaveBeenNthCalledWith(
      1,
      "/api/task/by-ticket-id/KAN-12",
      { method: "GET" },
    );
    expect(client.json).toHaveBeenNthCalledWith(
      2,
      "/api/task/by-ticket-id/KAN-12?workspaceId=workspace+1",
      { method: "GET" },
    );
    expect(client.json).toHaveBeenNthCalledWith(
      3,
      "/api/task/by-ticket-id/KAN-12?projectId=project+1",
      { method: "GET" },
    );
  });

  it("fetches the current task and sends a full body for update_task", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi
        .fn()
        .mockResolvedValueOnce({
          title: "Draft spec",
          description: "Write docs",
          status: "open",
          priority: "medium",
          projectId: "project-1",
          position: 4,
        })
        .mockResolvedValueOnce({ id: "task-1", status: "done" }),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("update_task")?.handler({
      taskId: "task-1",
      title: "Updated spec",
    });

    expect(client.json).toHaveBeenNthCalledWith(1, "/api/task/task-1", {
      method: "GET",
    });
    const putCall = client.json.mock.calls[1];
    expect(putCall?.[0]).toBe("/api/task/task-1");
    const putBody = JSON.parse(
      String((putCall?.[1] as { body?: string })?.body ?? "{}"),
    );
    expect(putBody).toEqual(
      expect.objectContaining({
        title: "Updated spec",
        description: "Write docs",
        status: "open",
        priority: "medium",
        projectId: "project-1",
        position: 4,
      }),
    );
    expect(result?.isError).toBe(false);
  });

  it("fetches the current project and sends a full body for update_project", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi
        .fn()
        .mockResolvedValueOnce({
          name: "Roadmap",
          slug: "roadmap",
        })
        .mockResolvedValueOnce({ id: "project-1", name: "Roadmap v2" }),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("update_project")?.handler({
      id: "project-1",
      name: "Roadmap v2",
    });

    expect(client.json).toHaveBeenNthCalledWith(1, "/api/project/project-1", {
      method: "GET",
    });
    const putCall = client.json.mock.calls[1];
    expect(putCall?.[0]).toBe("/api/project/project-1");
    const putBody = JSON.parse(
      String((putCall?.[1] as { body?: string })?.body ?? "{}"),
    );
    expect(putBody).toEqual({
      name: "Roadmap v2",
      icon: "Layout",
      slug: "roadmap",
      description: "",
      isPublic: false,
    });
    expect(result?.isError).toBe(false);
  });

  it("returns an MCP error result when the client request fails", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockRejectedValue(new Error("boom")),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("whoami")?.handler({});

    expect(result).toEqual({
      content: [
        {
          type: "text",
          text: JSON.stringify({ error: "boom" }, null, 2),
        },
      ],
      isError: true,
    });
  });

  it("validates label colors as hex values", () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn() };

    registerTools(server as never, { client: client as never });

    const schema = tools.get("create_label")?.config.inputSchema;
    expect(schema).toBeDefined();
    expect(() =>
      schema?.parse({
        name: "Bug",
        color: "red",
        workspaceId: "workspace-1",
      }),
    ).toThrow(/hex color/i);
  });

  it("validates task date filters as ISO datetimes with timezone", () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn() };

    registerTools(server as never, { client: client as never });

    const schema = tools.get("list_tasks")?.config.inputSchema;
    expect(schema).toBeDefined();
    expect(() =>
      schema?.parse({
        projectId: "project-1",
        dueBefore: "2026-04-04",
      }),
    ).toThrow();
  });

  it("creates a task relation with the expected body", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockResolvedValue({ id: "rel-1", relationType: "blocks" }),
    };

    registerTools(server as never, { client: client as never });

    const result = await tools.get("create_task_relation")?.handler({
      sourceTaskId: "task-1",
      targetTaskId: "task-2",
      relationType: "blocks",
    });

    expect(client.json).toHaveBeenCalledWith("/api/task-relation", {
      method: "POST",
      body: JSON.stringify({
        sourceTaskId: "task-1",
        targetTaskId: "task-2",
        relationType: "blocks",
      }),
    });
    expect(result?.isError).toBe(false);
  });

  it("validates relationType for create_task_relation", () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn() };

    registerTools(server as never, { client: client as never });

    const schema = tools.get("create_task_relation")?.config.inputSchema;
    expect(schema).toBeDefined();
    expect(() =>
      schema?.parse({
        sourceTaskId: "task-1",
        targetTaskId: "task-2",
        relationType: "duplicate",
      }),
    ).toThrow();
  });

  it("gets task relations by task id", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue([]) };

    registerTools(server as never, { client: client as never });

    await tools.get("get_task_relations")?.handler({ taskId: "task 1" });

    expect(client.json).toHaveBeenCalledWith("/api/task-relation/task%201", {
      method: "GET",
    });
  });

  it("deletes a task relation by id", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({}) };

    registerTools(server as never, { client: client as never });

    await tools.get("delete_task_relation")?.handler({ id: "rel-1" });

    expect(client.json).toHaveBeenCalledWith("/api/task-relation/rel-1", {
      method: "DELETE",
    });
  });

  it("scopes label tools to the workspace, a project, or a move", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({ id: "label-1" }) };
    registerTools(server as never, { client: client as never });

    await tools
      .get("list_workspace_labels")
      ?.handler({ workspaceId: "ws", scope: "project" });
    await tools.get("list_project_labels")?.handler({ projectId: "p 1" });
    await tools.get("create_label")?.handler({
      name: "Bug",
      color: "#ff0000",
      workspaceId: "ws",
    });
    await tools.get("create_project_label")?.handler({
      projectId: "p1",
      name: "Backend",
      color: "#00ff00",
    });
    await tools
      .get("move_project_label_to_workspace")
      ?.handler({ labelId: "label-1" });

    const calls = client.json.mock.calls.map(
      ([path, init]) => `${init.method} ${path}`,
    );
    expect(calls).toEqual([
      "GET /api/label/workspace/ws?scope=project",
      "GET /api/label/project/p%201",
      "POST /api/label/workspace",
      "POST /api/label/project/p1",
      "POST /api/label/label-1/move-to-workspace",
    ]);
    expect(JSON.parse(client.json.mock.calls[3][1].body)).toEqual({
      name: "Backend",
      color: "#00ff00",
    });
  });

  it("updates a label, keeping the field that was not given", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi
        .fn()
        .mockResolvedValueOnce({ id: "l1", name: "Old", color: "#111111" })
        .mockResolvedValueOnce({ id: "l1" }),
    };
    registerTools(server as never, { client: client as never });

    await tools.get("update_label")?.handler({ labelId: "l1", name: "New" });

    expect(client.json).toHaveBeenNthCalledWith(1, "/api/label/l1", {
      method: "GET",
    });
    expect(client.json).toHaveBeenNthCalledWith(2, "/api/label/l1", {
      method: "PUT",
      body: JSON.stringify({ name: "New", color: "#111111" }),
    });
    const schema = tools.get("update_label")?.config.inputSchema;
    expect(() => schema?.parse({ labelId: "l1" })).toThrow(/name, color/i);
  });

  it("deletes a task-associated label without an obsolete preflight", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({ id: "label-1" }) };
    registerTools(server as never, { client: client as never });
    const result = await tools.get("delete_label")?.handler({ id: "label-1" });
    expect(client.json).toHaveBeenCalledExactlyOnceWith("/api/label/label-1", {
      method: "DELETE",
      signal: expect.any(AbortSignal),
    });
    expect(result?.isError).toBe(false);
  });

  it("resumes workspace label deletion until the API completes it", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi
        .fn()
        .mockResolvedValueOnce({
          id: "label-1",
          taskId: null,
          pendingDeletion: true,
        })
        .mockResolvedValueOnce({ id: "label-1", taskId: null }),
    };
    registerTools(server as never, { client: client as never });
    const result = await tools.get("delete_label")?.handler({ id: "label-1" });
    expect(result?.isError).toBe(false);
    expect(client.json).toHaveBeenCalledTimes(2);
    expect(client.json).toHaveBeenNthCalledWith(2, "/api/label/label-1", {
      method: "DELETE",
      signal: expect.any(AbortSignal),
    });
  });

  it("returns saved progress when the overall deletion deadline expires", async () => {
    const { server, tools } = createServerMock();
    const controller = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(controller.signal);
    const progress = { id: "large", pendingDeletion: true };
    const client = {
      json: vi
        .fn()
        .mockResolvedValueOnce(progress)
        .mockImplementationOnce(async () => {
          controller.abort();
          throw new DOMException("Timed out", "TimeoutError");
        }),
    };
    try {
      registerTools(server as never, { client: client as never });
      const result = await tools.get("delete_label")?.handler({ id: "large" });
      expect(timeout).toHaveBeenCalledWith(10_000);
      expect(result?.isError).toBe(false);
      expect(client.json).toHaveBeenCalledTimes(2);
      expect(client.json).toHaveBeenLastCalledWith("/api/label/large", {
        method: "DELETE",
        signal: controller.signal,
      });
      expect(result?.content).toEqual([
        expect.objectContaining({
          text: expect.stringContaining('"pendingDeletion": true'),
        }),
      ]);
    } finally {
      timeout.mockRestore();
    }
  });

  it("returns resumable progress when a cascade exceeds one tool call", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockResolvedValue({ pendingDeletion: true }),
    };
    registerTools(server as never, { client: client as never });
    const result = await tools.get("delete_label")?.handler({ id: "large" });
    expect(result?.isError).toBe(false);
    expect(client.json).toHaveBeenCalledTimes(100);
    expect(result?.content).toEqual([
      expect.objectContaining({
        text: expect.stringContaining('"pendingDeletion": true'),
      }),
    ]);
  });

  it("lists the caller's tasks by role", async () => {
    const { server, tools } = createServerMock();
    const client = { json: vi.fn().mockResolvedValue({ tasks: [], total: 0 }) };
    registerTools(server as never, { client: client as never });

    await tools.get("list_assigned_tasks")?.handler({
      workspaceId: "w1",
      role: "collaborator",
    });
    await tools.get("list_assigned_tasks")?.handler({
      workspaceId: "w1",
      countOnly: true,
    });

    expect(client.json).toHaveBeenNthCalledWith(
      1,
      "/api/task/assigned?workspaceId=w1&role=collaborator",
      { method: "GET" },
    );
    // Without a role the API keeps its default: the tasks the caller is
    // responsible for.
    expect(client.json).toHaveBeenNthCalledWith(
      2,
      "/api/task/assigned?workspaceId=w1&countOnly=true",
      { method: "GET" },
    );
  });

  it("only accepts the roles the API knows", () => {
    const { server, tools } = createServerMock();
    registerTools(server as never, { client: { json: vi.fn() } as never });
    const schema = tools.get("list_assigned_tasks")?.config.inputSchema;

    expect(
      schema?.safeParse?.({ workspaceId: "w1", role: "admin" }).success,
    ).toBe(false);
  });

  it("reads the projects and tasks that still have no owner", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockResolvedValue({
        projectsWithoutLead: [],
        tasksWithoutAssignee: 0,
      }),
    };
    registerTools(server as never, { client: client as never });

    await tools.get("get_ownership_gaps")?.handler({ workspaceId: "w 1" });

    expect(client.json).toHaveBeenCalledWith(
      "/api/project/ownership-gaps?workspaceId=w%201",
      { method: "GET" },
    );
  });
});

describe("bulk task tools", () => {
  it.each([
    [
      "bulk_create_tasks",
      "POST",
      {
        clientId: "one",
        title: "Parent",
        description: "",
        status: "to-do",
        priority: "low",
      },
    ],
    [
      "bulk_update_tasks",
      "PATCH",
      { taskId: "t", changes: { dueDate: null, labels: { add: ["l"] } } },
    ],
  ] as const)(
    "sends %s in one request with the supplied key",
    async (name, method, task) => {
      const { server, tools } = createServerMock();
      const client = {
        json: vi.fn().mockResolvedValue({ success: true, tasks: [] }),
      };
      registerTools(server as never, { client: client as never });
      const result = await tools.get(name)!.handler({
        projectId: "project/id",
        tasks: [task],
        idempotencyKey: "stable-key",
      });
      expect(client.json).toHaveBeenCalledOnce();
      expect(client.json).toHaveBeenCalledWith("/api/task/bulk/project%2Fid", {
        method,
        headers: { "Idempotency-Key": "stable-key" },
        body: JSON.stringify({ tasks: [task] }),
      });
      expect(JSON.parse(result.content[0]!.text)).toEqual({
        success: true,
        tasks: [],
      });
    },
  );
  it("passes dry run without a key and preserves API errors", async () => {
    const { server, tools } = createServerMock();
    const client = {
      json: vi.fn().mockRejectedValue(
        Object.assign(new Error("conflict"), {
          apiStatus: 409,
          apiResponse: { message: "conflict", code: "CONFLICT" },
        }),
      ),
    };
    registerTools(server as never, { client: client as never });
    const result = await tools.get("bulk_update_tasks")!.handler({
      projectId: "p",
      dryRun: true,
      tasks: [{ taskId: "t", changes: { dueDate: null } }],
    });
    expect(client.json).toHaveBeenCalledWith("/api/task/bulk/p", {
      method: "PATCH",
      body: JSON.stringify({
        dryRun: true,
        tasks: [{ taskId: "t", changes: { dueDate: null } }],
      }),
    });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({
      status: 409,
      error: { message: "conflict", code: "CONFLICT" },
    });
  });
});

it("bulk creation forwards both parent reference forms and rejects over 500 items", async () => {
  const { server, tools } = createServerMock();
  const client = { json: vi.fn().mockResolvedValue({ success: true }) };
  registerTools(server as never, { client: client as never });
  const base = {
    title: "task",
    description: "",
    status: "to-do",
    priority: "low",
  };
  const tasks = [
    { ...base, clientId: "a" },
    { ...base, clientId: "b", parent: { clientId: "a" } },
    { ...base, clientId: "c", parent: { taskId: "existing" } },
    { ...base, clientId: "child-d", parent: { clientId: "d" } },
    { ...base, clientId: "d" },
  ];
  await tools
    .get("bulk_create_tasks")!
    .handler({ projectId: "p", dryRun: true, tasks });
  expect(client.json).toHaveBeenCalledOnce();
  const [path, init] = client.json.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  expect(path).toBe("/api/task/bulk/p");
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({ dryRun: true, tasks });
  client.json.mockClear();
  const result = await tools.get("bulk_create_tasks")!.handler({
    projectId: "p",
    dryRun: true,
    tasks: Array.from({ length: 501 }, (_, i) => ({
      ...base,
      clientId: String(i),
    })),
  });
  expect(result.isError).toBe(true);
  expect(client.json).not.toHaveBeenCalled();
});
