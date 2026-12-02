import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function addTaskCollaborators(taskId: string, userIds: string[]) {
  const response = await client.task[":id"].collaborators.$post({
    param: { id: taskId },
    json: { userIds },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default addTaskCollaborators;
