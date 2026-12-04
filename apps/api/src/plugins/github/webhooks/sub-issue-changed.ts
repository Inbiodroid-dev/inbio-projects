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
  const integrations = await findAllIntegrationsByRepo(payload);
  for (const integration of integrations) {
    const child = await findExternalLink(
      integration.id,
      "issue",
      String(payload.sub_issue.number),
    );
    if (!child) continue;
    if (payload.action === "parent_issue_removed") {
      await detachSubtask(child.taskId);
      continue;
    }
    if (
      payload.parent_issue_repo &&
      payload.parent_issue_repo.id !== payload.repository.id
    )
      continue;
    const findParent = () =>
      findExternalLink(
        integration.id,
        "issue",
        String(payload.parent_issue.number),
      );
    let parent = await findParent();
    if (!parent) {
      // The parent issue may predate the integration or have been filtered out.
      await handleIssueOpened(
        {
          action: "opened",
          issue: payload.parent_issue,
          installation: payload.installation,
          repository: payload.repository,
        } as Parameters<typeof handleIssueOpened>[0],
        integration.id,
      );
      parent = await findParent();
    }
    if (!parent || parent.taskId === child.taskId) continue;
    try {
      await attachSubtask(parent.taskId, child.taskId);
    } catch (error) {
      console.error("Could not mirror GitHub sub-issue as a subtask", {
        integrationId: integration.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
