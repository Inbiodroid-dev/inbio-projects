import { publishEvent } from "../../events";
import {
  syncLabelToGitHub,
  removeLabelFromGitHub,
} from "../../plugins/github/utils/sync-label-to-github";
import {
  syncLabelToGitlab,
  removeLabelFromGitlab,
} from "../../plugins/gitlab/utils/sync-label-to-gitlab";
import {
  syncLabelToGitea,
  removeLabelFromGitea,
} from "../../plugins/gitea/utils/sync-label-to-gitea";
import { publishSubtaskReassignment } from "../subtask-assignment";
import { publishTaskMutation } from "./task-mutation-effects";
import type { prepareBulkCreateTransaction } from "./bulk-create-tasks";
import type { prepareBulkPatchTransaction } from "./bulk-patch-tasks";
import type { labelTable, taskTable } from "../../database/schema";

type CreateEvents = NonNullable<
  Extract<
    Awaited<ReturnType<typeof prepareBulkCreateTransaction>>,
    { events: unknown }
  >["events"]
>;
type PatchEvents = NonNullable<
  Awaited<ReturnType<typeof prepareBulkPatchTransaction>>["events"]
>;
type Label = typeof labelTable.$inferSelect;
type Task = typeof taskTable.$inferSelect;

async function labelEffect(
  label: Label,
  task: Task,
  userId: string,
  workspaceId: string,
  added: boolean,
) {
  const operations = added
    ? [
        syncLabelToGitHub(task.id, label.name, label.color),
        syncLabelToGitlab(task.id, label.name, label.color),
        syncLabelToGitea(task.id, label.name, label.color),
      ]
    : [
        removeLabelFromGitHub(task.id, label.name),
        removeLabelFromGitlab(task.id, label.name),
        removeLabelFromGitea(task.id, label.name),
      ];
  for (const operation of operations)
    operation.catch((error) =>
      console.error("Failed to sync task label:", error),
    );
  await publishEvent(added ? "task.label_assigned" : "task.label_unassigned", {
    label,
    task: { id: task.id, projectId: task.projectId, workspaceId },
    taskId: task.id,
    projectId: task.projectId,
    userId,
    type: added ? "label_assigned" : "label_unassigned",
  });
}

export async function publishBulkCreateEffects(events: CreateEvents) {
  const tasks = new Map(events.tasks.map((task) => [task.id, task]));
  for (const task of events.tasks)
    await publishEvent("task.created", {
      ...task,
      taskId: task.id,
      userId: task.userId ?? "",
      currentUserId: events.currentUserId,
      type: "created",
      content: null,
    });
  for (const collaborator of events.collaborators) {
    const task = tasks.get(collaborator.taskId);
    if (task)
      await publishEvent("task.collaborator_added", {
        taskId: task.id,
        projectId: task.projectId,
        userId: events.currentUserId,
        title: task.title,
        collaboratorId: collaborator.userId,
        type: "collaborator_added",
      });
  }
  for (const relation of events.relations)
    await publishEvent("task-relation.created", {
      ...relation,
      taskId: relation.sourceTaskId,
      projectId: events.projectId,
      userId: events.currentUserId,
    });
  for (const label of events.labels) {
    const task = label.taskId && tasks.get(label.taskId);
    if (task)
      await labelEffect(
        label,
        task,
        events.currentUserId,
        events.workspaceId,
        true,
      );
  }
}

export async function publishBulkPatchEffects(events: PatchEvents) {
  const added = new Map(
    events.addedLabels.map((label) => [
      `${label.taskId}\0${label.name}`,
      label,
    ]),
  );
  for (const { before, after, added: labels, removed } of events.tasks) {
    await publishTaskMutation(before, after, events.currentUserId);
    await publishEvent("task.updated", {
      taskId: after.id,
      projectId: after.projectId,
      title: after.title,
      status: after.status,
      userId: events.currentUserId,
    });
    if (before.integrationId !== after.integrationId && after.integrationId)
      await publishEvent("task.repository_changed", {
        taskId: after.id,
        projectId: after.projectId,
        integrationId: after.integrationId,
      });
    for (const label of labels) {
      const saved = added.get(`${after.id}\0${label.name}`);
      if (saved)
        await labelEffect(
          saved,
          after,
          events.currentUserId,
          events.workspaceId,
          true,
        );
    }
    for (const label of removed)
      await labelEffect(
        label,
        after,
        events.currentUserId,
        events.workspaceId,
        false,
      );
  }
  await publishSubtaskReassignment(
    events.reassignedSubtasks,
    events.currentUserId,
  );
}
