import { describe, expect, it, vi } from "vite-plus/test";
import { registerTools } from "./register.js";

type Tool = {
  config: {
    inputSchema: { safeParse: (value: unknown) => { success: boolean } };
  };
  handler: (args: Record<string, unknown>) => Promise<{ isError?: boolean }>;
};

function setup() {
  const tools = new Map<string, Tool>();
  const server = {
    registerTool: vi.fn(
      (name: string, config: Tool["config"], handler: Tool["handler"]) => {
        tools.set(name, { config, handler });
      },
    ),
  };
  const client = { json: vi.fn().mockResolvedValue({ ok: true }) };
  registerTools(server as never, { client: client as never });
  return { tools, client };
}

const sentBody = (client: ReturnType<typeof setup>["client"]) =>
  JSON.parse(
    String((client.json.mock.calls[0] as [string, RequestInit])[1].body),
  );

const task = {
  title: "T",
  description: "",
  priority: "low",
  status: "to-do",
};

describe("task repository", () => {
  it.each([["repo-b"], [null]])(
    "create_task sends integrationId %s",
    async (integrationId) => {
      const { tools, client } = setup();
      await tools
        .get("create_task")!
        .handler({ ...task, projectId: "p1", userId: "u1", integrationId });
      expect(sentBody(client).integrationId).toBe(integrationId);
    },
  );

  it("create_task omits integrationId when it is not given", async () => {
    const { tools, client } = setup();
    await tools
      .get("create_task")!
      .handler({ ...task, projectId: "p1", userId: "u1" });
    expect(sentBody(client)).not.toHaveProperty("integrationId");
  });

  it("create_subtask sends integrationId", async () => {
    const { tools, client } = setup();
    await tools.get("create_subtask")!.handler({
      ...task,
      parentTaskId: "t1",
      projectId: "p1",
      integrationId: "repo-b",
    });
    expect(sentBody(client)).toMatchObject({
      parentTaskId: "t1",
      integrationId: "repo-b",
    });
  });

  it("accepts integrationId in the create schemas", () => {
    const { tools } = setup();
    for (const integrationId of ["repo-b", null]) {
      expect(
        tools.get("create_task")!.config.inputSchema.safeParse({
          ...task,
          projectId: "p1",
          userId: "u1",
          integrationId,
        }).success,
      ).toBe(true);
    }
    expect(
      tools.get("create_task")!.config.inputSchema.safeParse({
        ...task,
        projectId: "p1",
        userId: "u1",
        integrationId: "",
      }).success,
    ).toBe(false);
  });

  it("bulk_create_tasks forwards integrationId per task", async () => {
    const { tools, client } = setup();
    const tasks = [
      { ...task, clientId: "a", integrationId: "repo-b" },
      { ...task, clientId: "b", integrationId: null },
      { ...task, clientId: "c" },
    ];
    const result = await tools
      .get("bulk_create_tasks")!
      .handler({ projectId: "p", dryRun: true, tasks });
    expect(result.isError).toBeFalsy();
    expect(sentBody(client)).toEqual({ dryRun: true, tasks });
  });
});

describe("update_task repository", () => {
  it.each([["repo-b"], [null]])(
    "sends integrationId %s to the repository route",
    async (integrationId) => {
      const { tools, client } = setup();
      const result = await tools
        .get("update_task")!
        .handler({ taskId: "t/1", integrationId });
      expect(result.isError).toBeFalsy();
      expect(client.json).toHaveBeenCalledTimes(1);
      const [path, init] = client.json.mock.calls[0] as [string, RequestInit];
      expect(path).toBe("/api/task/repository/t%2F1");
      expect(init.method).toBe("PUT");
      expect(JSON.parse(String(init.body))).toEqual({ integrationId });
    },
  );

  it("changes the repository before the status", async () => {
    const { tools, client } = setup();
    await tools.get("update_task")!.handler({
      taskId: "t1",
      integrationId: "repo-b",
      status: "in-review",
    });
    const paths = client.json.mock.calls.map(([path]) => path);
    expect(paths).toEqual(["/api/task/repository/t1", "/api/task/status/t1"]);
  });

  it("does not call the repository route when integrationId is omitted", async () => {
    const { tools, client } = setup();
    await tools.get("update_task")!.handler({ taskId: "t1", status: "done" });
    expect(client.json.mock.calls.map(([path]) => path)).not.toContain(
      "/api/task/repository/t1",
    );
  });

  it("rejects an empty integrationId", () => {
    const { tools } = setup();
    expect(
      tools
        .get("update_task")!
        .config.inputSchema.safeParse({ taskId: "t1", integrationId: "" })
        .success,
    ).toBe(false);
  });
});

describe("bulk_update_tasks repository", () => {
  it("forwards integrationId per task change", async () => {
    const { tools, client } = setup();
    const tasks = [
      { taskId: "a", changes: { integrationId: "repo-b" } },
      { taskId: "b", changes: { integrationId: null } },
      { taskId: "c", changes: { priority: "low" } },
    ];
    const result = await tools
      .get("bulk_update_tasks")!
      .handler({ projectId: "p", dryRun: true, tasks });
    expect(result.isError).toBeFalsy();
    expect(client.json.mock.calls[0]![0]).toBe("/api/task/bulk/p");
    expect(sentBody(client)).toEqual({ dryRun: true, tasks });
  });

  it("rejects an empty integrationId", () => {
    const { tools } = setup();
    expect(
      tools.get("bulk_update_tasks")!.config.inputSchema.safeParse({
        projectId: "p",
        tasks: [{ taskId: "a", changes: { integrationId: "" } }],
      }).success,
    ).toBe(false);
  });
});

describe("list_project_repositories", () => {
  it("lists a project's repositories with the ids tasks accept", async () => {
    const { tools, client } = setup();
    client.json.mockResolvedValue([
      {
        id: "repo-a",
        projectId: "p/1",
        repositoryOwner: "acme",
        repositoryName: "firmware",
        installationId: 7,
        isActive: true,
        requiresVerification: false,
        issueDirection: "incoming",
        pullRequestDirection: "both",
        targetBranch: "develop",
        branchPattern: "{slug}-{number}",
        customBranchRegex: null,
        defaultAssigneeId: "u1",
      },
    ]);
    const result = (await tools
      .get("list_project_repositories")!
      .handler({ projectId: "p/1" })) as {
      content: Array<{ text: string }>;
    };
    expect(client.json).toHaveBeenCalledWith(
      "/api/github-integration/project/p%2F1/integrations",
      { method: "GET" },
    );
    expect(JSON.parse(result.content[0].text)).toEqual([
      {
        id: "repo-a",
        repository: "acme/firmware",
        isActive: true,
        requiresVerification: false,
        issueDirection: "incoming",
        pullRequestDirection: "both",
        targetBranch: "develop",
        branchPattern: "{slug}-{number}",
        customBranchRegex: null,
      },
    ]);
  });
});
