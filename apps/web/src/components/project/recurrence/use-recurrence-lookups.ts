import { useMemo } from "react";
import { isParentTask } from "@/components/kanban-board/task-groups";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import useGetLabelsByProject from "@/hooks/queries/label/use-get-labels-by-project";
import { useGetTasks } from "@/hooks/queries/task/use-get-tasks";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import type { PickOption } from "./multi-pick";
import type { ParentOption } from "./parent-picker";

/** What the recurrence form can choose from in this project. */
export default function useRecurrenceLookups(projectId: string) {
  const { data: workspace } = useActiveWorkspace();
  const { data: members = [] } = useGetProjectMembers({
    workspaceId: workspace?.id ?? "",
    projectId,
  });
  const { data: columns = [] } = useGetColumns(projectId);
  const { data: allLabels = [] } = useGetLabelsByProject(projectId);
  const { data: repositories = [] } = useListGithubIntegrations(projectId);
  const { data: board } = useGetTasks(projectId);

  const people = useMemo<PickOption[]>(
    () =>
      members.map((member) => ({
        value: member.id,
        label: member.name || member.email,
      })),
    [members],
  );
  const labels = useMemo<PickOption[]>(() => {
    const byName = new Map<string, PickOption>();
    for (const label of allLabels)
      if (!byName.has(label.name) || label.taskId === null)
        byName.set(label.name, { value: label.id, label: label.name });
    return [...byName.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [allLabels]);
  const statuses = useMemo<PickOption[]>(
    () => columns.map((column) => ({ value: column.slug, label: column.name })),
    [columns],
  );
  const parents = useMemo<ParentOption[]>(
    () =>
      (board?.columns ?? []).flatMap((column) =>
        column.tasks
          .filter((task) => isParentTask(task))
          .map((task) => ({
            value: task.id,
            label: task.title,
            hint: [task.number != null ? `#${task.number}` : null, column.name]
              .filter(Boolean)
              .join(" · "),
          })),
      ),
    [board],
  );

  return { people, labels, statuses, parents, repositories };
}
