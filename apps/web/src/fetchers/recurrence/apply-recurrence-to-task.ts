import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function applyRecurrenceToTask({
  id,
  taskId,
}: {
  id: string;
  taskId: string;
}) {
  const response = await client.recurrence[":id"].apply[":taskId"].$post({
    param: { id, taskId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default applyRecurrenceToTask;
