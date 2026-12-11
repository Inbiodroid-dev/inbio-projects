import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type GetLabelsByTaskRequest = InferRequestType<
  (typeof client)["label"]["task"][":taskId"]["$get"]
>["param"];

// Callers work with one list; each label's projectId says which scope it has.
async function getLabelsByTask({ taskId }: GetLabelsByTaskRequest) {
  const response = await client.label.task[":taskId"].$get({
    param: { taskId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  const { project, workspace } = await response.json();
  return [...project, ...workspace];
}

export default getLabelsByTask;
