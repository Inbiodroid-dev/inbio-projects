import type { QueryClient } from "@tanstack/react-query";
import getTask from "@/fetchers/task/get-task";
import getLabelsByTask from "@/fetchers/label/get-labels-by-task";
import type { ProjectWithTasks } from "@/types/project";
import type BoardTask from "@/types/task";
import type { Task } from "./model";

const FRESH_MS = 30_000;
const CONCURRENCY = 8;
type Labels = Awaited<ReturnType<typeof getLabelsByTask>>;
type Source = { task: Task; labels: Array<Pick<Labels[number], "name">> };

function fresh(client: QueryClient, key: readonly unknown[], now: number) {
  const state = client.getQueryState(key);
  return Boolean(
    state?.data !== undefined &&
    !state.isInvalidated &&
    state.fetchStatus === "idle" &&
    now - state.dataUpdatedAt <= FRESH_MS,
  );
}
function completeBoardTask(task: BoardTask): boolean {
  return (
    task.descriptionDeferred === false &&
    task.priority !== null &&
    task.parentTask !== undefined
  );
}

/** Only the fully assembled board and non-invalidated, recent detail queries are reused. */
export async function loadSources(
  client: QueryClient,
  projectId: string,
  taskIds: string[],
  signal?: AbortSignal,
  /** The board does not carry a task's repository, so reading it needs the detail. */
  withRepository = false,
): Promise<Source[]> {
  const now = Date.now();
  const boardKey = ["tasks", projectId] as const;
  const boardState = client.getQueryState(boardKey);
  const board = fresh(client, boardKey, now)
    ? client.getQueryData<ProjectWithTasks>(boardKey)
    : undefined;
  const boardTasks = new Map(
    (board
      ? [
          ...board.columns.flatMap((column) => column.tasks),
          ...board.plannedTasks,
          ...board.archivedTasks,
        ]
      : []
    ).map((task) => [task.id, task]),
  );
  const boardTime = boardState?.dataUpdatedAt ?? 0;
  const result: Source[] = new Array(taskIds.length);
  let next = 0;
  async function worker() {
    while (next < taskIds.length) {
      signal?.throwIfAborted();
      const index = next++;
      const id = taskIds[index];
      const boardTask = boardTasks.get(id);
      const taskKey = ["task", id] as const;
      const labelsKey = ["labels", id] as const;
      const detailState = client.getQueryState(taskKey);
      const labelState = client.getQueryState(labelsKey);
      const cachedDetail =
        client.getQueryData<Awaited<ReturnType<typeof getTask>>>(taskKey);
      const cachedLabels = client.getQueryData<Labels>(labelsKey);
      const completeDetail =
        cachedDetail &&
        cachedDetail.descriptionDeferred !== true &&
        cachedDetail.parentTask !== undefined &&
        cachedDetail.projectId === projectId &&
        cachedDetail.priority != null;
      const detailFresh = Boolean(
        completeDetail && fresh(client, taskKey, now),
      );
      const labelsFresh =
        Array.isArray(cachedLabels) && fresh(client, labelsKey, now);
      const boardDetailUsable =
        boardTask &&
        completeBoardTask(boardTask) &&
        (!withRepository || boardTask.integrationId !== undefined) &&
        !detailState?.isInvalidated &&
        detailState?.fetchStatus !== "fetching";
      const boardLabelsUsable =
        boardTask?.labels !== undefined &&
        !labelState?.isInvalidated &&
        labelState?.fetchStatus !== "fetching";
      const preferDetail =
        detailFresh &&
        (!boardDetailUsable || (detailState?.dataUpdatedAt ?? 0) > boardTime);
      const preferLabels =
        labelsFresh &&
        (!boardLabelsUsable || (labelState?.dataUpdatedAt ?? 0) > boardTime);
      const task = preferDetail
        ? cachedDetail!
        : boardDetailUsable
          ? boardTask
          : await client.fetchQuery({
              queryKey: taskKey,
              queryFn: () => getTask(id),
              staleTime: completeDetail ? FRESH_MS : 0,
            });
      signal?.throwIfAborted();
      const labels = preferLabels
        ? cachedLabels!
        : ((boardLabelsUsable ? boardTask?.labels : undefined) ??
          (await client.fetchQuery({
            queryKey: labelsKey,
            queryFn: () => getLabelsByTask({ taskId: id }),
            staleTime: Array.isArray(cachedLabels) ? FRESH_MS : 0,
          })));
      if (!labels) throw new Error("Task labels are unavailable");
      result[index] = { task, labels };
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, taskIds.length) }, () =>
      worker(),
    ),
  );
  return result;
}
