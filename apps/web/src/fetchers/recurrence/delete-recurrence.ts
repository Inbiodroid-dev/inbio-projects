import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function deleteRecurrence({ id }: { id: string }) {
  const response = await client.recurrence[":id"].$delete({ param: { id } });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default deleteRecurrence;
