import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";
import { bulkHeaders, type BulkRequest } from "./bulk-request";

type Request = InferRequestType<
  (typeof client)["task"]["bulk"][":projectId"]["$patch"]
>;
export type BulkPatchTasksRequest = BulkRequest<Request["json"]>;

export default async function bulkPatchTasks({
  projectId,
  body,
  idempotencyKey,
}: BulkPatchTasksRequest) {
  const response = await client.task.bulk[":projectId"].$patch({
    param: { projectId },
    json: body,
    header: bulkHeaders(idempotencyKey, body.dryRun),
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
