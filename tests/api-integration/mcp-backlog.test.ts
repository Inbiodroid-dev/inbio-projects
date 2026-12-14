import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createApp } from "../../apps/api/src/index";
import {
  registerMcpTools,
  toMcpToolRegistrar,
} from "../../apps/api/src/mcp/tools";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  addMemberToWorkspace,
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

describe("API integration: MCP backlog status routes", () => {
  beforeEach(resetTestDatabase);

  it("runs backlog tools through MCP and enforces workspace permissions", async () => {
    const member = await createWorkspaceMember();
    const viewer = await addMemberToWorkspace(member.workspace.id, "viewer");
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const session = mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input, init) =>
        app.request(input instanceof Request ? input : String(input), init),
      );
    const server = new McpServer({ name: "kaneo-test", version: "1.0.0" });
    registerMcpTools(
      toMcpToolRegistrar(server),
      "http://localhost",
      "test-token",
    );
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const call = async (name: string, args: Record<string, unknown>) => {
        const result = await client.callTool({ name, arguments: args });
        const content = result.content as Array<{ type: string; text: string }>;
        expect(content[0].type).toBe("text");
        return { result, body: JSON.parse(content[0].text) };
      };
      const input = {
        projectId: project.id,
        title: "MCP backlog task",
        description: "",
        priority: "low",
        status: "planned",
        userId: member.user.id,
        startDate: "2026-12-01T00:00:00.000Z",
        dueDate: "2026-12-30T00:00:00.000Z",
      };
      const created = await call("create_task", input);
      expect(created.result.isError).toBeFalsy();
      expect(created.body).toMatchObject({ status: "planned", columnId: null });
      const taskId = created.body.id as string;

      for (const status of [columns.todo.slug, "planned"]) {
        const moved = await call("update_task", { taskId, status });
        expect(moved.result.isError).toBeFalsy();
        expect(moved.body).toMatchObject({
          status,
          columnId: status === "planned" ? null : columns.todo.id,
          startDate: input.startDate,
          dueDate: input.dueDate,
        });
        const listed = await call("list_tasks", {
          projectId: project.id,
          status,
        });
        expect(listed.result.isError).toBeFalsy();
        const tasks =
          status === "planned"
            ? listed.body.data.plannedTasks
            : listed.body.data.columns.flatMap(
                (column: { tasks: unknown[] }) => column.tasks,
              );
        expect(tasks).toEqual(
          expect.arrayContaining([expect.objectContaining({ id: taskId })]),
        );
      }

      session.mockRestore();
      mockAuthenticatedSession(viewer);
      const deniedCreate = await call("create_task", input);
      expect(deniedCreate.result.isError).toBe(true);
      expect(deniedCreate.body.status).toBe(403);
      const deniedMove = await call("update_task", {
        taskId,
        status: columns.todo.slug,
      });
      expect(deniedMove.result.isError).toBe(true);
      expect(deniedMove.body.status).toBe(403);
      const unchanged = await call("list_tasks", {
        projectId: project.id,
        status: "planned",
      });
      expect(unchanged.body.data.plannedTasks).toEqual([
        expect.objectContaining({ id: taskId }),
      ]);
    } finally {
      await client.close();
      await server.close();
      fetchSpy.mockRestore();
    }
  });

  it("creates a planned task and moves it to a column and back without changing dates", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const headers = { "Content-Type": "application/json" };
    const dueDate = "2026-12-30T00:00:00.000Z";
    const response = await app.request(`/api/task/${project.id}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Backlog task",
        description: "",
        priority: "low",
        status: "planned",
        userId: member.user.id,
        dueDate,
      }),
    });
    expect(response.status).toBe(200);
    const task = await response.json();
    expect(task).toMatchObject({ status: "planned", columnId: null });
    const board = async () =>
      (await (await app.request(`/api/task/tasks/${project.id}`)).json()).data;
    let data = await board();
    expect(data.plannedTasks.map((item: { id: string }) => item.id)).toContain(
      task.id,
    );
    expect(
      data.columns
        .flatMap((column: { tasks: { id: string }[] }) => column.tasks)
        .map((item: { id: string }) => item.id),
    ).not.toContain(task.id);
    for (const status of ["to-do", "planned"]) {
      const moved = await app.request(`/api/task/status/${task.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ status }),
      });
      expect(moved.status).toBe(200);
      expect(await moved.json()).toMatchObject({ status, dueDate });
      data = await board();
      const inBacklog = data.plannedTasks.some(
        (item: { id: string }) => item.id === task.id,
      );
      const inColumn = data.columns.some(
        (column: { tasks: { id: string }[] }) =>
          column.tasks.some((item) => item.id === task.id),
      );
      expect(inBacklog).toBe(status === "planned");
      expect(inColumn).toBe(status === "to-do");
    }
  });
});
