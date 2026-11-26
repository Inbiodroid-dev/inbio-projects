import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type UpdateCustomFieldRequest = InferRequestType<
  (typeof client)["custom-field"][":id"]["$patch"]
>["json"];

async function updateCustomField({
  id,
  body,
}: {
  id: string;
  body: UpdateCustomFieldRequest;
}) {
  const response = await client["custom-field"][":id"].$patch({
    param: { id },
    json: body,
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default updateCustomField;
