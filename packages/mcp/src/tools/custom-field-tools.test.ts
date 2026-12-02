import { describe, expect, it, vi } from "vite-plus/test";
import { registerTools } from "./register.js";

type Handler = (args: Record<string, unknown>) => Promise<{
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}>;

function setup() {
  const tools = new Map<string, Handler>();
  const server = {
    registerTool: vi.fn((name: string, _config: unknown, handler: Handler) => {
      tools.set(name, handler);
    }),
  };
  const client = { json: vi.fn().mockResolvedValue({ ok: true }) };
  registerTools(server as never, { client: client as never });
  return { tools, client };
}

describe("custom field tools", () => {
  it("lists a project's custom fields", async () => {
    const { tools, client } = setup();

    await tools.get("list_custom_fields")?.({ projectId: "p/1" });

    expect(client.json).toHaveBeenCalledWith(
      "/api/custom-field/project/p%2F1",
      {
        method: "GET",
      },
    );
  });

  it("creates a custom field with the given definition", async () => {
    const { tools, client } = setup();
    const args = {
      projectId: "p1",
      name: "Rigor",
      type: "dropdown",
      options: ["ligero", "estándar", "completo"],
    };

    await tools.get("create_custom_field")?.(args);

    expect(client.json).toHaveBeenCalledWith("/api/custom-field", {
      method: "POST",
      body: JSON.stringify(args),
    });
  });

  it("rejects an unknown field type", async () => {
    const { tools, client } = setup();

    const result = await tools.get("create_custom_field")?.({
      projectId: "p1",
      name: "X",
      type: "person",
    });

    expect(result?.isError).toBe(true);
    expect(client.json).not.toHaveBeenCalled();
  });

  it("updates a custom field with a PATCH", async () => {
    const { tools, client } = setup();
    const body = {
      name: "Nivel de rigor",
      options: [{ originalValue: "light", value: "ligero" }, { value: "full" }],
    };

    await tools.get("update_custom_field")?.({ id: "f/1", ...body });

    expect(client.json).toHaveBeenCalledWith("/api/custom-field/f%2F1", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  });

  it("does not delete a custom field without confirm: true", async () => {
    const { tools, client } = setup();

    for (const args of [{ id: "f1" }, { id: "f1", confirm: false }]) {
      const result = await tools.get("delete_custom_field")?.(args);

      expect(result?.isError).toBe(true);
      expect(result?.content[0]?.text).toContain("approve");
    }
    expect(client.json).not.toHaveBeenCalled();
  });

  it("deletes a custom field once confirmed", async () => {
    const { tools, client } = setup();

    await tools.get("delete_custom_field")?.({ id: "f1", confirm: true });

    expect(client.json).toHaveBeenCalledWith("/api/custom-field/f1", {
      method: "DELETE",
    });
  });

  it("reads a task's custom field values", async () => {
    const { tools, client } = setup();

    await tools.get("get_task_custom_fields")?.({ taskId: "t1" });

    expect(client.json).toHaveBeenCalledWith("/api/custom-field/task/t1", {
      method: "GET",
    });
  });

  it("sets one custom field value", async () => {
    const { tools, client } = setup();

    await tools.get("set_task_custom_field")?.({
      taskId: "t1",
      fieldId: "f1",
      value: "2.5",
    });

    expect(client.json).toHaveBeenCalledWith("/api/custom-field/value", {
      method: "PUT",
      body: JSON.stringify({ taskId: "t1", fieldId: "f1", value: "2.5" }),
    });
  });

  it("sends customFields when creating a task", async () => {
    const { tools, client } = setup();
    const customFields = [{ fieldId: "f1", value: "2" }];

    await tools.get("create_task")?.({
      projectId: "p1",
      title: "T",
      description: "",
      priority: "low",
      status: "to-do",
      userId: "u1",
      customFields,
    });

    const [, init] = client.json.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ customFields });
  });

  it("omits customFields from create_task when none are given", async () => {
    const { tools, client } = setup();

    await tools.get("create_task")?.({
      projectId: "p1",
      title: "T",
      description: "",
      priority: "low",
      status: "to-do",
      userId: "u1",
    });

    const [, init] = client.json.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).not.toHaveProperty("customFields");
  });

  it("sends customFields when creating a subtask", async () => {
    const { tools, client } = setup();
    const customFields = [{ fieldId: "f1", value: "1" }];

    await tools.get("create_subtask")?.({
      parentTaskId: "t1",
      projectId: "p1",
      title: "S",
      description: "",
      priority: "low",
      status: "to-do",
      customFields,
    });

    const [path, init] = client.json.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/task/p1");
    expect(JSON.parse(String(init.body))).toMatchObject({
      parentTaskId: "t1",
      customFields,
    });
  });

  it("sends collaborators when creating a subtask", async () => {
    const { tools, client } = setup();

    await tools.get("create_subtask")?.({
      parentTaskId: "t1",
      projectId: "p1",
      title: "S",
      description: "",
      priority: "low",
      status: "to-do",
      collaboratorIds: ["u2", "u3"],
    });

    const [, init] = client.json.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      parentTaskId: "t1",
      collaboratorIds: ["u2", "u3"],
    });
  });

  it("omits collaborators from create_subtask when none are given", async () => {
    const { tools, client } = setup();

    await tools.get("create_subtask")?.({
      parentTaskId: "t1",
      projectId: "p1",
      title: "S",
      description: "",
      priority: "low",
      status: "to-do",
    });

    const [, init] = client.json.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).not.toHaveProperty("collaboratorIds");
  });
});
