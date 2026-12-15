import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAnonymousSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

describe("public board custom field privacy", () => {
  beforeEach(resetTestDatabase);

  it("ignores complete, incomplete and nonexistent custom field filters for anonymous callers", async () => {
    const member = await createWorkspaceMember();
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    await db
      .update(schema.projectTable)
      .set({ isPublic: true })
      .where(eq(schema.projectTable.id, project.id));
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        projectId: project.id,
        title: "Public",
        number: 1,
        status: columns.todo.slug,
        columnId: columns.todo.id,
        userId: member.user.id,
      })
      .returning();
    const [field] = await db
      .insert(schema.customFieldDefinitionTable)
      .values({ projectId: project.id, name: "Private field", type: "text" })
      .returning();
    await db
      .insert(schema.customFieldValueTable)
      .values({ fieldId: field.id, taskId: task.id, value: "private-secret" });
    mockAnonymousSession();
    const { app } = createApp();
    const path = `/api/public-project/${project.id}`;
    const baseline = await app.request(path);
    expect(baseline.status).toBe(200);
    const baselineBody = await baseline.json();
    expect(JSON.stringify(baselineBody)).not.toContain("private-secret");
    expect(JSON.stringify(baselineBody)).not.toContain(field.id);
    for (const query of [
      `customFieldId=${field.id}&customFieldValue=private-secret`,
      `customFieldId=${field.id}&customFieldValue=wrong`,
      `customFieldId=${field.id}`,
      "customFieldValue=private-secret",
      "customFieldId=missing&customFieldValue=private-secret",
    ]) {
      const response = await app.request(`${path}?${query}`);
      expect(response.status).toBe(baseline.status);
      expect(await response.json()).toEqual(baselineBody);
    }
  });
});
