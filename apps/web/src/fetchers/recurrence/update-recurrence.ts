import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type UpdateRecurrenceRequest = InferRequestType<
  (typeof client.recurrence)[":id"]["$patch"]
>["json"];

async function updateRecurrence({
  id,
  json,
}: {
  id: string;
  json: UpdateRecurrenceRequest;
}) {
  const response = await client.recurrence[":id"].$patch({
    param: { id },
    json,
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default updateRecurrence;
