import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";
import { bulkHeaders, type BulkRequest } from "./bulk-request";

type Request = InferRequestType<
  (typeof client)["task"][":taskId"]["subtasks"]["bulk"]["$post"]
>;
export type BulkCreateSubtasksRequest = BulkRequest<Request["json"]> & {
  taskId: string;
};

export default async function bulkCreateSubtasks({
  taskId,
  body,
  idempotencyKey,
}: BulkCreateSubtasksRequest) {
  const response = await client.task[":taskId"].subtasks.bulk.$post({
    param: { taskId },
    json: body,
    header: bulkHeaders(idempotencyKey, body.dryRun),
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
