import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function updateTaskRepository(
  taskId: string,
  integrationId: string | null,
) {
  const response = await client.task.repository[":id"].$put({
    param: { id: taskId },
    json: { integrationId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default updateTaskRepository;
