import { attachSubtask, detachSubtask } from "../services/set-task-parent";
import { findExternalLink } from "../services/link-manager";
import { findAllIntegrationsByRepo } from "../services/task-service";
import { handleIssueOpened } from "./issue-opened";

type IssueRef = { number: number } & Record<string, unknown>;

type SubIssuePayload = {
  action: "parent_issue_added" | "parent_issue_removed";
  parent_issue: IssueRef;
  parent_issue_repo?: { id: number };
  sub_issue: IssueRef;
  installation?: { id: number };
  repository: {
    id: number;
    owner: { login: string };
    name: string;
    full_name: string;
  };
};

function importIssue(
  payload: SubIssuePayload,
  issue: IssueRef,
  integrationId: string,
) {
  return handleIssueOpened(
    {
      action: "opened",
      issue,
      installation: payload.installation,
      repository: payload.repository,
    } as Parameters<typeof handleIssueOpened>[0],
    integrationId,
  );
}

/**
 * Mirrors the GitHub sub-issue hierarchy onto the tasks of the linked project.
 * Only same-repository hierarchies are mirrored, and our own addSubIssue calls
 * come back here as no-ops because the relation already exists.
 */
export async function handleSubIssueChanged(payload: SubIssuePayload) {
  if (
    payload.action !== "parent_issue_added" &&
    payload.action !== "parent_issue_removed"
  )
    return;
  const integrations = await findAllIntegrationsByRepo(payload, {
    issues: true,
  });
  const tag = `[GitHub Webhook] ${payload.action} #${payload.sub_issue.number} -> #${payload.parent_issue.number}:`;
  if (!integrations.length)
    console.log(`${tag} no linked integration for this repository`);
  for (const integration of integrations) {
    const findChild = () =>
      findExternalLink(
        integration.id,
        "issue",
        String(payload.sub_issue.number),
      );
    let child = await findChild();
    if (!child && payload.action === "parent_issue_added") {
      // GitHub sends this event alongside issues.opened, in either order. The
      // import is idempotent, so a concurrent issues.opened cannot duplicate it.
      await importIssue(payload, payload.sub_issue, integration.id);
      child = await findChild();
    }
    if (!child) {
      console.log(`${tag} the sub-issue has no task, skipping`);
      continue;
    }
    if (payload.action === "parent_issue_removed") {
      console.log(`${tag} detached: ${await detachSubtask(child.taskId)}`);
      continue;
    }
    if (
      payload.parent_issue_repo &&
      payload.parent_issue_repo.id !== payload.repository.id
    ) {
      console.log(`${tag} parent is in another repository, skipping`);
      continue;
    }
    const findParent = () =>
      findExternalLink(
        integration.id,
        "issue",
        String(payload.parent_issue.number),
      );
    let parent = await findParent();
    if (!parent) {
      // The parent issue may predate the integration or have been filtered out.
      await importIssue(payload, payload.parent_issue, integration.id);
      parent = await findParent();
    }
    if (!parent || parent.taskId === child.taskId) {
      console.log(`${tag} the parent issue has no task, skipping`);
      continue;
    }
    try {
      const changed = await attachSubtask(parent.taskId, child.taskId);
      console.log(`${tag} ${changed ? "linked as subtask" : "already linked"}`);
    } catch (error) {
      console.error("Could not mirror GitHub sub-issue as a subtask", {
        integrationId: integration.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
