import { and, eq } from "drizzle-orm";
import type { Octokit } from "octokit";
import db from "../../../database";
import { taskRelationTable } from "../../../database/schema";
import { findExternalLinkByTaskAndType } from "./link-manager";

type Repo = { owner: string; repo: string };

async function addSubIssue(
  octokit: Octokit,
  { owner, repo }: Repo,
  parentNumber: number,
  childNumber: number,
) {
  try {
    const { data } = await octokit.rest.issues.get({
      owner,
      repo,
      issue_number: childNumber,
    });
    await octokit.rest.issues.addSubIssue({
      owner,
      repo,
      issue_number: parentNumber,
      sub_issue_id: data.id,
    });
  } catch (error) {
    // 422 means GitHub already has this relationship (or refuses it); the
    // issue itself exists either way, so the task export must not fail.
    if ((error as { status?: number }).status === 422) return;
    console.error("Failed to link GitHub sub-issue", {
      parentNumber,
      childNumber,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Mirrors the task hierarchy as GitHub sub-issues, in both orders so it works
 * whichever of the parent and the subtask was exported first.
 */
export async function linkSubIssues(
  octokit: Octokit,
  repo: Repo,
  integrationId: string,
  taskId: string,
  issueNumber: number,
) {
  const relations = await db
    .select({
      sourceTaskId: taskRelationTable.sourceTaskId,
      targetTaskId: taskRelationTable.targetTaskId,
    })
    .from(taskRelationTable)
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        eq(taskRelationTable.targetTaskId, taskId),
      ),
    );
  for (const { sourceTaskId } of relations) {
    const parent = await findExternalLinkByTaskAndType(
      sourceTaskId,
      integrationId,
      "issue",
    );
    if (parent)
      await addSubIssue(octokit, repo, Number(parent.externalId), issueNumber);
  }
  const children = await db
    .select({ targetTaskId: taskRelationTable.targetTaskId })
    .from(taskRelationTable)
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        eq(taskRelationTable.sourceTaskId, taskId),
      ),
    );
  for (const { targetTaskId } of children) {
    const child = await findExternalLinkByTaskAndType(
      targetTaskId,
      integrationId,
      "issue",
    );
    if (child)
      await addSubIssue(octokit, repo, issueNumber, Number(child.externalId));
  }
}
