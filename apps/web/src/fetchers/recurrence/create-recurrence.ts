import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type CreateRecurrenceRequest = InferRequestType<
  typeof client.recurrence.$post
>["json"];

async function createRecurrence(json: CreateRecurrenceRequest) {
  const response = await client.recurrence.$post({ json });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default createRecurrence;
