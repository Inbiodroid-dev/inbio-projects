import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";
import { bulkHeaders, type BulkRequest } from "./bulk-request";

type Request = InferRequestType<
  (typeof client)["task"]["bulk"][":projectId"]["$post"]
>;
export type BulkCreateTasksRequest = BulkRequest<Request["json"]>;

export default async function bulkCreateTasks({
  projectId,
  body,
  idempotencyKey,
}: BulkCreateTasksRequest) {
  const response = await client.task.bulk[":projectId"].$post({
    param: { projectId },
    json: body,
    header: bulkHeaders(idempotencyKey, body.dryRun),
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
