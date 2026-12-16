import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { subscribeToEvent } from "../../apps/api/src/events";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

beforeEach(resetTestDatabase);

async function fixture(role = "admin") {
  const member = await createWorkspaceMember({ role });
  const { project, columns } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  mockAuthenticatedSession(member.user);
  const { app } = createApp();

  async function addField(
    values: Partial<typeof schema.customFieldDefinitionTable.$inferInsert>,
  ) {
    const [field] = await db
      .insert(schema.customFieldDefinitionTable)
      .values({
        projectId: project.id,
        name: "Rigor",
        type: "dropdown",
        required: false,
        options: ["light", "full"],
        position: 1,
        ...values,
      })
      .returning();
    if (!field) throw new Error("field was not created");
    return field;
  }

  async function addTasks(count: number) {
    const rows = await db
      .insert(schema.taskTable)
      .values(
        Array.from({ length: count }, (_, i) => ({
          isParentTask: true,
          projectId: project.id,
          title: `Task ${i + 1}`,
          number: i + 1,
          status: "to-do",
          columnId: columns.todo.id,
        })),
      )
      .returning({ id: schema.taskTable.id });
    return rows.map((row) => row.id);
  }

  async function setValues(fieldId: string, taskIds: string[], value: string) {
    for (let i = 0; i < taskIds.length; i += 500) {
      await db
        .insert(schema.customFieldValueTable)
        .values(
          taskIds
            .slice(i, i + 500)
            .map((taskId) => ({ taskId, fieldId, value })),
        );
    }
  }

  async function valuesOf(fieldId: string) {
    const rows = await db
      .select()
      .from(schema.customFieldValueTable)
      .where(eq(schema.customFieldValueTable.fieldId, fieldId));
    return rows.map((row) => row.value);
  }

  async function definition(fieldId: string) {
    const [row] = await db
      .select()
      .from(schema.customFieldDefinitionTable)
      .where(eq(schema.customFieldDefinitionTable.id, fieldId));
    return row;
  }

  const patch = (fieldId: string, body: unknown) =>
    app.request(`/api/custom-field/${fieldId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  return {
    member,
    project,
    app,
    addField,
    addTasks,
    setValues,
    valuesOf,
    definition,
    patch,
  };
}

describe("PATCH /api/custom-field/{id}", () => {
  it("renames the field and its options, carrying task selections and the default", async () => {
    const { addField, addTasks, setValues, valuesOf, definition, patch } =
      await fixture();
    const field = await addField({ defaultValue: "light" });
    const [a, b] = await addTasks(2);
    await setValues(field.id, [a as string], "light");
    await setValues(field.id, [b as string], "full");

    const response = await patch(field.id, {
      name: "Nivel de rigor",
      options: [
        { originalValue: "light", value: "ligero" },
        { originalValue: "full", value: "full" },
        { value: "estándar" },
      ],
    });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({
      id: field.id,
      name: "Nivel de rigor",
      options: ["ligero", "full", "estándar"],
      defaultValue: "ligero",
    });
    expect((await valuesOf(field.id)).sort()).toEqual(["full", "ligero"]);
    expect((await definition(field.id))?.options).toEqual([
      "ligero",
      "full",
      "estándar",
    ]);
  });

  it("renames only the field when no options are sent", async () => {
    const { addField, definition, patch } = await fixture();
    const field = await addField({});

    const response = await patch(field.id, { name: "Rigor level" });

    expect(response.status).toBe(200);
    expect(await definition(field.id)).toMatchObject({
      name: "Rigor level",
      options: ["light", "full"],
    });
  });

  it("refuses to remove an option that a task uses and changes nothing", async () => {
    const { addField, addTasks, setValues, valuesOf, definition, patch } =
      await fixture();
    const field = await addField({});
    const [a] = await addTasks(1);
    await setValues(field.id, [a as string], "full");

    const response = await patch(field.id, {
      name: "Renamed",
      options: [{ originalValue: "light", value: "ligero" }],
    });

    expect(response.status).toBe(400);
    expect(await valuesOf(field.id)).toEqual(["full"]);
    expect(await definition(field.id)).toMatchObject({
      name: "Rigor",
      options: ["light", "full"],
    });
  });

  it("removes an option that nothing uses", async () => {
    const { addField, addTasks, setValues, valuesOf, definition, patch } =
      await fixture();
    const field = await addField({});
    const [a] = await addTasks(1);
    await setValues(field.id, [a as string], "light");

    const response = await patch(field.id, {
      options: [{ originalValue: "light", value: "light" }],
    });

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await definition(field.id))?.options).toEqual(["light"]);
    expect(await valuesOf(field.id)).toEqual(["light"]);
  });

  it("rewrites each entry of a multiselect value", async () => {
    const { addField, addTasks, setValues, valuesOf, patch } = await fixture();
    const field = await addField({
      type: "multiselect",
      options: ["a", "b", "c"],
    });
    const [task] = await addTasks(1);
    await setValues(field.id, [task as string], '["a","c"]');

    const response = await patch(field.id, {
      options: [
        { originalValue: "a", value: "x" },
        { originalValue: "b", value: "b" },
        { originalValue: "c", value: "c" },
      ],
    });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await valuesOf(field.id)).toEqual(['["x","c"]']);
  });

  it("migrates more values than fit in one batch", async () => {
    const { addField, addTasks, setValues, valuesOf, patch } = await fixture();
    const field = await addField({});
    const taskIds = await addTasks(1_100);
    await setValues(field.id, taskIds, "light");

    const response = await patch(field.id, {
      options: [
        { originalValue: "light", value: "ligero" },
        { originalValue: "full", value: "full" },
      ],
    });

    expect(response.status, await response.clone().text()).toBe(200);
    const values = await valuesOf(field.id);
    expect(values).toHaveLength(1_100);
    expect(values.every((value) => value === "ligero")).toBe(true);
  });

  it("rejects a stale updatedAt and accepts the current one", async () => {
    const { addField, definition, patch } = await fixture();
    const field = await addField({});
    const stale = new Date(field.updatedAt.getTime() - 1_000).toISOString();

    const rejected = await patch(field.id, { name: "Late", updatedAt: stale });
    expect(rejected.status).toBe(409);
    expect((await definition(field.id))?.name).toBe("Rigor");

    const accepted = await patch(field.id, {
      name: "On time",
      updatedAt: field.updatedAt.toISOString(),
    });
    expect(accepted.status).toBe(200);
    expect((await definition(field.id))?.name).toBe("On time");
  });

  it("rejects invalid requests", async () => {
    const { addField, patch } = await fixture();
    const text = await addField({ type: "text", options: null });
    const dropdown = await addField({ name: "Other", position: 2 });

    expect((await patch(text.id, { options: [{ value: "x" }] })).status).toBe(
      400,
    );
    expect((await patch(dropdown.id, {})).status).toBe(400);
    expect((await patch(dropdown.id, { name: "  " })).status).toBe(400);
    expect((await patch(dropdown.id, { type: "text" })).status).toBe(400);
    expect((await patch("missing-field", { name: "X" })).status).toBe(404);
  });

  it("publishes custom-field.updated for the project", async () => {
    const { addField, project, patch } = await fixture();
    const field = await addField({});
    const received = vi.fn();
    await subscribeToEvent<{ projectId: string }>(
      "custom-field.updated",
      async (data) => {
        received(data.projectId);
      },
    );

    const response = await patch(field.id, { name: "Renamed" });

    expect(response.status).toBe(200);
    expect(received).toHaveBeenCalledWith(project.id);
  });
});

describe("custom field edit authorization", () => {
  async function restrictedFixture(permissions: Record<string, string[]>) {
    const base = await fixture("limited");
    await db.insert(schema.workspaceRoleTable).values({
      workspaceId: base.member.workspace.id,
      role: "limited",
      permission: JSON.stringify(permissions),
    });
    mockAuthenticatedSession(base.member.user);
    return base;
  }

  it("requires project:update", async () => {
    const { addField, definition, patch } = await restrictedFixture({
      project: ["read"],
      task: ["update"],
    });
    const field = await addField({});

    const response = await patch(field.id, { name: "Nope" });

    expect(response.status).toBe(403);
    expect((await definition(field.id))?.name).toBe("Rigor");
  });

  it("allows a member with project:update", async () => {
    const { addField, definition, patch } = await restrictedFixture({
      project: ["update"],
    });
    const field = await addField({});

    const response = await patch(field.id, { name: "Allowed" });

    expect(response.status).toBe(200);
    expect((await definition(field.id))?.name).toBe("Allowed");
  });

  it("does not reveal or edit fields of another workspace", async () => {
    const { addField, definition, patch } = await fixture();
    const field = await addField({});
    const outsider = await createWorkspaceMember({ role: "admin" });
    mockAuthenticatedSession(outsider.user);

    const response = await patch(field.id, { name: "Hijacked" });

    expect(response.status).toBe(404);
    expect((await definition(field.id))?.name).toBe("Rigor");
  });
});
