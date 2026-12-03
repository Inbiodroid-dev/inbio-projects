import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type CreateWorkspaceLabelRequest = InferRequestType<
  (typeof client)["label"]["workspace"]["$post"]
>["json"];

async function createWorkspaceLabel({
  name,
  color,
  taskId,
  workspaceId,
}: CreateWorkspaceLabelRequest) {
  const response = await client.label.workspace.$post({
    json: { name, color, taskId, workspaceId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default createWorkspaceLabel;
