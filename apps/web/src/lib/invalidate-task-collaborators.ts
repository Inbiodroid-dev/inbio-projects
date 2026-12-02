import type { QueryClient } from "@tanstack/react-query";

// Collaborators show on the task detail, its board card and the activity feed,
// and move the caller's "where I collaborate" list.
export function invalidateTaskCollaborators(
  queryClient: QueryClient,
  task: { id: string; projectId: string },
) {
  void queryClient.invalidateQueries({ queryKey: ["task", task.id] });
  void queryClient.invalidateQueries({ queryKey: ["tasks", task.projectId] });
  void queryClient.invalidateQueries({ queryKey: ["activities", task.id] });
  void queryClient.invalidateQueries({ queryKey: ["assigned-tasks"] });
}
