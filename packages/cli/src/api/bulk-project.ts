import { Effect, Schema } from "effect";
import { KaneoApi } from "./kaneo-api.js";

export const sendProjectBulk = Effect.fnUntraced(function* (
  method: "POST" | "PATCH",
  projectId: string,
  body: unknown,
  idempotencyKey?: string,
) {
  const api = yield* KaneoApi;
  return yield* api.request(
    method,
    `/api/task/bulk/${encodeURIComponent(projectId)}`,
    Schema.Unknown,
    {
      body,
      ...(idempotencyKey
        ? { headers: { "Idempotency-Key": idempotencyKey } }
        : {}),
    },
  );
});
