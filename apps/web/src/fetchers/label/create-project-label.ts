import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

type Request = InferRequestType<
  (typeof client)["label"]["project"][":projectId"]["$post"]
>;

export type CreateProjectLabelRequest = Request["json"] & Request["param"];

async function createProjectLabel({
  projectId,
  name,
  color,
  taskId,
}: CreateProjectLabelRequest) {
  const response = await client.label.project[":projectId"].$post({
    param: { projectId },
    json: { name, color, taskId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default createProjectLabel;
