import { and, eq, isNull, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import * as v from "valibot";
import db from "../../database";
import {
  integrationTable,
  projectTable,
  taskTable,
} from "../../database/schema";
import {
  defaultGitHubConfig,
  githubConfigSchema,
} from "../../plugins/github/config";
import { verifyRepositoryOwner } from "./verify-repository-owner";

async function createGithubIntegration({
  userId,
  projectId,
  repositoryOwner,
  repositoryName,
}: {
  userId: string;
  projectId: string;
  repositoryOwner: string;
  repositoryName: string;
}) {
  const project = await db.query.projectTable.findFirst({
    where: eq(projectTable.id, projectId),
  });

  if (!project) {
    throw new HTTPException(404, { message: "Project not found" });
  }

  const binding = await verifyRepositoryOwner(
    userId,
    repositoryOwner,
    repositoryName,
  );
  const { installationId } = binding;

  // Each repository binds once per project; reconnecting it re-verifies the
  // same integration so its issue and pull request links keep their meaning.
  const integrations = await db.query.integrationTable.findMany({
    where: and(
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, "github"),
    ),
  });
  let existingIntegration: (typeof integrations)[number] | undefined;
  let previousConfig = {};
  let unidentified = false;
  for (const integration of integrations) {
    let previous: unknown;
    try {
      previous = JSON.parse(integration.config);
    } catch {
      previous = null;
    }
    const parsed = v.safeParse(githubConfigSchema, previous);
    const repositoryId =
      integration.repositoryId ??
      (parsed.success ? parsed.output.repositoryId : undefined);
    const sameRepository =
      repositoryId !== undefined && repositoryId !== null
        ? repositoryId === binding.repositoryId
        : parsed.success &&
          parsed.output.repositoryOwner.toLowerCase() ===
            binding.repositoryOwner.toLowerCase() &&
          parsed.output.repositoryName.toLowerCase() ===
            binding.repositoryName.toLowerCase();
    if (!sameRepository) {
      // Without a numeric ID a renamed copy of this repository looks different.
      if (repositoryId === undefined || repositoryId === null)
        unidentified = true;
      continue;
    }
    existingIntegration = integration;
    if (parsed.success) previousConfig = parsed.output;
    break;
  }
  if (!existingIntegration && unidentified)
    // It may already be this repository; a second binding would split its links.
    throw new HTTPException(409, {
      message:
        "Verify or disconnect the GitHub integration whose repository cannot be identified before connecting another repository",
    });
  const config = { ...defaultGitHubConfig, ...previousConfig, ...binding };

  if (existingIntegration) {
    const [updatedIntegration] = await db
      .update(integrationTable)
      .set({
        config: JSON.stringify(config),
        repositoryId: binding.repositoryId,
        isActive: true,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrationTable.id, existingIntegration.id),
          eq(integrationTable.config, existingIntegration.config),
        ),
      )
      .returning();

    if (!updatedIntegration)
      throw new HTTPException(409, {
        message: "GitHub integration changed; refresh before reconnecting",
      });

    return {
      id: updatedIntegration.id,
      projectId: updatedIntegration?.projectId,
      repositoryOwner: binding.repositoryOwner,
      repositoryName: binding.repositoryName,
      installationId,
      requiresVerification: false,
      isActive: updatedIntegration?.isActive,
      createdAt: updatedIntegration?.createdAt,
      updatedAt: updatedIntegration?.updatedAt,
    };
  }

  const [newIntegration] = await db
    .insert(integrationTable)
    .values({
      projectId,
      type: "github",
      config: JSON.stringify(config),
      repositoryId: binding.repositoryId,
      isActive: true,
    })
    .onConflictDoNothing({
      target: [integrationTable.projectId, integrationTable.repositoryId],
      where: sql`${integrationTable.type} = 'github'`,
    })
    .returning();

  if (!newIntegration)
    throw new HTTPException(409, {
      message: "This repository was just connected; refresh and try again",
    });

  // The first repository keeps the single-repository behaviour: existing tasks
  // export to it. Later repositories are chosen per task.
  if (!integrations.length)
    await db
      .update(taskTable)
      .set({ integrationId: newIntegration.id })
      .where(
        and(
          eq(taskTable.projectId, projectId),
          isNull(taskTable.integrationId),
        ),
      );

  return {
    id: newIntegration?.id,
    projectId: newIntegration?.projectId,
    repositoryOwner: binding.repositoryOwner,
    repositoryName: binding.repositoryName,
    installationId,
    requiresVerification: false,
    isActive: newIntegration?.isActive,
    createdAt: newIntegration?.createdAt,
    updatedAt: newIntegration?.updatedAt,
  };
}

export default createGithubIntegration;
