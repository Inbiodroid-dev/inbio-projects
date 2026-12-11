import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import createProject from "../../apps/api/src/project/controllers/create-project";
import { DEFAULT_WORKFLOW_RULES } from "../../apps/api/src/workflow-rule/default-workflow-rules";
import { resolveWorkflowStatus } from "../../apps/api/src/workflow-rule/resolve-workflow-status";
import { resetTestDatabase } from "./helpers/database";
import { createWorkspaceMember } from "./helpers/fixtures";

beforeEach(resetTestDatabase);

async function newProject() {
  const { user, workspace } = await createWorkspaceMember();
  const project = await createProject(
    workspace.id,
    "Saved rules",
    "Folder",
    "SR",
    user.id,
    user.id,
  );
  if (!project) throw new Error("Project was not created");
  return project;
}

it("saves every default rule when a project is created", async () => {
  const project = await newProject();
  const rules = await db
    .select({
      integrationType: schema.workflowRuleTable.integrationType,
      eventType: schema.workflowRuleTable.eventType,
      slug: schema.columnTable.slug,
    })
    .from(schema.workflowRuleTable)
    .innerJoin(
      schema.columnTable,
      eq(schema.columnTable.id, schema.workflowRuleTable.columnId),
    )
    .where(eq(schema.workflowRuleTable.projectId, project.id));
  const expected = Object.entries(DEFAULT_WORKFLOW_RULES).flatMap(
    ([integrationType, defaults]) =>
      defaults.map(({ eventType, slug }) => ({
        integrationType,
        eventType,
        slug,
      })),
  );
  expect(rules).toHaveLength(expected.length);
  expect(rules).toEqual(expect.arrayContaining(expected));
});

it("resolves an event only through its saved rule", async () => {
  const project = await newProject();
  expect(await resolveWorkflowStatus(project.id, "github", "pr_closed")).toBe(
    "in-progress",
  );
  expect(await resolveWorkflowStatus(project.id, "gitea", "pr_closed")).toBe(
    null,
  );
  await db
    .delete(schema.workflowRuleTable)
    .where(eq(schema.workflowRuleTable.projectId, project.id));
  expect(
    await resolveWorkflowStatus(project.id, "github", "pr_opened"),
  ).toBeNull();
});
