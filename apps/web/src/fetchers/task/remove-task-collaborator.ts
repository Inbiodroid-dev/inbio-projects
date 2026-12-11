import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function removeTaskCollaborator(taskId: string, userId: string) {
  const response = await client.task[":id"].collaborators[":userId"].$delete({
    param: { id: taskId, userId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default removeTaskCollaborator;
