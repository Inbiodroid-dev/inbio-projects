import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { auth } from "../../apps/api/src/auth";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import {
  registerMcpTools,
  toMcpToolRegistrar,
} from "../../apps/api/src/mcp/tools";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const headers = { "content-type": "application/json" };
const json = (body: unknown) => ({ headers, body: JSON.stringify(body) });

describe("workspace label permissions", () => {
  beforeEach(resetTestDatabase);

  it.each(["owner", "admin", "custom"])(
    "allows %s with explicit permissions to manage definitions",
    async (role) => {
      const member = await createWorkspaceMember({ role });
      if (role === "custom")
        await db.insert(schema.workspaceRoleTable).values({
          workspaceId: member.workspace.id,
          role,
          permission: JSON.stringify({
            label: ["read", "create", "update", "delete"],
          }),
        });
      mockAuthenticatedSession(member.user);
      const { app } = createApp();
      const create = await app.request("/api/label/workspace", {
        method: "POST",
        ...json({
          workspaceId: member.workspace.id,
          name: "Original",
          color: "red",
        }),
      });
      expect(create.status).toBe(200);
      const label = await create.json();
      expect(
        (
          await app.request(`/api/label/${label.id}`, {
            method: "PUT",
            ...json({ name: "Renamed", color: "blue" }),
          })
        ).status,
      ).toBe(200);
      expect(
        (await app.request(`/api/label/${label.id}`, { method: "DELETE" }))
          .status,
      ).toBe(200);
    },
  );

  it("denies member definition changes but permits task label assignment and bulk operations", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const [label] = await db
      .insert(schema.labelTable)
      .values({
        workspaceId: member.workspace.id,
        name: "Existing",
        color: "#ff0000",
      })
      .returning();
    const [projectLabel] = await db
      .insert(schema.labelTable)
      .values({
        workspaceId: member.workspace.id,
        projectId: project.id,
        name: "Project",
        color: "blue",
      })
      .returning();
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const create = {
      workspaceId: member.workspace.id,
      name: "Denied",
      color: "red",
    };
    expect(
      (
        await app.request("/api/label/workspace", {
          method: "POST",
          ...json(create),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/label/${label.id}`, {
          method: "PUT",
          ...json({ name: "Denied", color: "red" }),
        })
      ).status,
    ).toBe(403);
    expect(
      (await app.request(`/api/label/${label.id}`, { method: "DELETE" }))
        .status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/label/${projectLabel.id}/move-to-workspace`, {
          method: "POST",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/label/project/${project.id}`, {
          method: "POST",
          ...json({ name: "Denied project", color: "red" }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/label/${projectLabel.id}`, {
          method: "PUT",
          ...json({ name: "Denied project", color: "red" }),
        })
      ).status,
    ).toBe(403);
    const taskResponse = await app.request(`/api/task/${project.id}`, {
      method: "POST",
      ...json({
        title: "Single",
        description: "",
        priority: "low",
        status: "to-do",
        userId: member.user.id,
      }),
    });
    expect(taskResponse.status).toBe(200);
    const task = await taskResponse.json();
    expect(
      (
        await app.request("/api/label/workspace", {
          method: "POST",
          ...json({ ...create, taskId: task.id }),
        })
      ).status,
    ).toBe(403);
    const attach = await app.request(`/api/label/${label.id}/task`, {
      method: "PUT",
      ...json({ taskId: task.id }),
    });
    expect(attach.status).toBe(200);
    const copy = await attach.json();
    expect(
      (await app.request(`/api/label/${copy.id}/task`, { method: "DELETE" }))
        .status,
    ).toBe(200);
    const bulk = await app.request(`/api/task/bulk/${project.id}`, {
      method: "POST",
      headers: { ...headers, "idempotency-key": "create" },
      body: JSON.stringify({
        tasks: [
          {
            clientId: "one",
            title: "Bulk",
            description: "",
            priority: "low",
            status: "to-do",
            userId: member.user.id,
            labelIds: [label.id, projectLabel.id],
          },
        ],
      }),
    });
    expect(bulk.status).toBe(200);
    for (const operation of ["addLabel", "removeLabel"]) {
      const response = await app.request("/api/task/bulk", {
        method: "PATCH",
        ...json({ taskIds: [task.id], operation, value: label.id }),
      });
      expect(response.status).toBe(200);
    }
    const patches = [{ add: [label.id] }, { remove: [label.id] }];
    for (const [index, labels] of patches.entries()) {
      const response = await app.request(`/api/task/bulk/${project.id}`, {
        method: "PATCH",
        headers: { ...headers, "idempotency-key": `patch-${index}` },
        body: JSON.stringify({
          tasks: [{ taskId: task.id, changes: { labels } }],
        }),
      });
      expect(response.status).toBe(200);
    }
  });

  it("leaves project label management available to roles with project:update", async () => {
    const member = await createWorkspaceMember({ role: "custom" });
    await db.insert(schema.workspaceRoleTable).values({
      workspaceId: member.workspace.id,
      role: "custom",
      permission: JSON.stringify({
        project: ["read", "update"],
        task: ["read", "update"],
      }),
    });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const response = await app.request(`/api/label/project/${project.id}`, {
      method: "POST",
      ...json({ name: "Project", color: "red" }),
    });
    expect(response.status).toBe(200);
    const label = await response.json();
    expect(
      (
        await app.request(`/api/label/${label.id}/move-to-workspace`, {
          method: "POST",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/label/${label.id}`, {
          method: "PUT",
          ...json({ name: "Changed", color: "blue" }),
        })
      ).status,
    ).toBe(200);
    expect(
      (await app.request(`/api/label/${label.id}`, { method: "DELETE" }))
        .status,
    ).toBe(200);
  });

  it("does not allow a label manager without task:update to alter task labels", async () => {
    const member = await createWorkspaceMember({ role: "label-manager" });
    await db.insert(schema.workspaceRoleTable).values({
      workspaceId: member.workspace.id,
      role: "label-manager",
      permission: JSON.stringify({
        project: ["read"],
        task: ["read"],
        label: ["read", "update"],
      }),
    });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const [task] = await db
      .insert(schema.taskTable)
      .values({ projectId: project.id, title: "Task" })
      .returning();
    const [definition, copy] = await db
      .insert(schema.labelTable)
      .values([
        { workspaceId: member.workspace.id, name: "Existing", color: "red" },
        {
          workspaceId: member.workspace.id,
          name: "Existing",
          color: "red",
          taskId: task.id,
        },
      ])
      .returning();
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    expect(
      (
        await app.request(`/api/label/${definition.id}/task`, {
          method: "PUT",
          ...json({ taskId: task.id }),
        })
      ).status,
    ).toBe(403);
    expect(
      (await app.request(`/api/label/${copy.id}/task`, { method: "DELETE" }))
        .status,
    ).toBe(403);
    for (const operation of ["addLabel", "removeLabel"]) {
      expect(
        (
          await app.request("/api/task/bulk", {
            method: "PATCH",
            ...json({ taskIds: [task.id], operation, value: definition.id }),
          })
        ).status,
      ).toBe(403);
    }
    expect(
      (
        await app.request(`/api/task/bulk/${project.id}`, {
          method: "PATCH",
          headers: { ...headers, "idempotency-key": "denied" },
          body: JSON.stringify({
            tasks: [
              {
                taskId: task.id,
                changes: { labels: { remove: [definition.id] } },
              },
            ],
          }),
        })
      ).status,
    ).toBe(403);
    expect(
      await db.query.labelTable.findFirst({
        where: eq(schema.labelTable.id, copy.id),
      }),
    ).toBeDefined();
    expect(
      (
        await app.request(`/api/label/${definition.id}`, {
          method: "PUT",
          ...json({ name: "Updated", color: "blue" }),
        })
      ).status,
    ).toBe(200);
  });

  it("enforces the new task:update API key scope independently of label:update", async () => {
    const member = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const [task] = await db
      .insert(schema.taskTable)
      .values({ projectId: project.id, title: "Task" })
      .returning();
    const [label] = await db
      .insert(schema.labelTable)
      .values({
        workspaceId: member.workspace.id,
        name: "Existing",
        color: "red",
      })
      .returning();
    const oldKey = await auth.api.createApiKey({
      body: {
        userId: member.user.id,
        name: "Label scope",
        permissions: { label: ["update"] },
      },
    });
    const newKey = await auth.api.createApiKey({
      body: {
        userId: member.user.id,
        name: "Task scope",
        permissions: { task: ["update"] },
      },
    });
    const { app } = createApp();
    const attach = (key: string) =>
      app.request(`/api/label/${label.id}/task`, {
        method: "PUT",
        headers: { ...headers, "x-api-key": key },
        body: JSON.stringify({ taskId: task.id }),
      });
    const denied = await attach(oldKey.key);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({
      code: "API_KEY_SCOPE",
      missingPermissions: ["task:update"],
    });
    expect((await attach(newKey.key)).status).toBe(200);
    const deniedDefinition = await app.request(`/api/label/${label.id}`, {
      method: "PUT",
      headers: { ...headers, "x-api-key": newKey.key },
      body: JSON.stringify({ name: "Changed", color: "blue" }),
    });
    expect(deniedDefinition.status).toBe(403);
  });

  it("migrates member rows only, preserving other actions and custom roles", async () => {
    const member = await createWorkspaceMember();
    const permission = {
      task: ["read", "update"],
      label: ["create", "read", "update", "delete", "other"],
    };
    for (const role of ["member", "custom"])
      await db.insert(schema.workspaceRoleTable).values({
        workspaceId: member.workspace.id,
        role,
        permission: JSON.stringify(permission),
      });
    const migration = readFileSync(
      new URL(
        "../../apps/api/drizzle/0073_member_workspace_label_permissions.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.execute(sql.raw(migration));
    const rows = await db
      .select()
      .from(schema.workspaceRoleTable)
      .where(eq(schema.workspaceRoleTable.workspaceId, member.workspace.id));
    expect(
      JSON.parse(rows.find((row) => row.role === "member")!.permission),
    ).toEqual({ task: ["read", "update"], label: ["read", "other"] });
    expect(
      JSON.parse(rows.find((row) => row.role === "custom")!.permission),
    ).toEqual(permission);
  });

  it("enforces permissions through MCP tools", async () => {
    const member = await createWorkspaceMember();
    const session = mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input, init) =>
        app.request(input instanceof Request ? input : String(input), init),
      );
    const server = new McpServer({ name: "test", version: "1" });
    registerMcpTools(toMcpToolRegistrar(server), "http://localhost", "test");
    const client = new Client({ name: "test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b);
      await client.connect(a);
      const args = {
        workspaceId: member.workspace.id,
        name: "MCP",
        color: "#ff0000",
      };
      const denied = await client.callTool({
        name: "create_label",
        arguments: args,
      });
      expect(denied.isError).toBe(true);
      expect(
        JSON.parse((denied.content as { text: string }[])[0].text).status,
      ).toBe(403);
      session.mockRestore();
      await db
        .update(schema.workspaceUserTable)
        .set({ role: "admin" })
        .where(eq(schema.workspaceUserTable.userId, member.user.id));
      mockAuthenticatedSession(member.user);
      const allowed = await client.callTool({
        name: "create_label",
        arguments: args,
      });
      expect(allowed.isError).toBeFalsy();
    } finally {
      await client.close();
      await server.close();
      fetchSpy.mockRestore();
    }
  });
});
