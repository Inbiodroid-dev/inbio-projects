import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../database";
import { bulkIdempotencyTable } from "../database/schema";
import { bulkIdempotencyHeaders } from "../task/schema";
import { hashBulkPayload } from "./hash-payload";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type BulkIdempotencyScope = {
  workspaceId: string;
  projectId: string;
  userId: string;
  operation: "bulk-create" | "bulk-update" | `bulk-subtasks:${string}`;
  key?: string;
};

/** Caller must authorize first and commit the supplied transaction before publishing events. */
export async function executeIdempotentBulk<Result, Events>(
  tx: Transaction,
  scope: BulkIdempotencyScope,
  payload: unknown,
  parseResponse: (value: unknown) => Result,
  execute: () => Promise<{ result: Result; events: Events }>,
): Promise<{ result: Result; events: Events | null; replayed: boolean }> {
  const parsed = bulkIdempotencyHeaders.safeParse({
    "idempotency-key": scope.key,
  });
  const key = parsed.success ? parsed.data["idempotency-key"] : undefined;
  if (!key)
    throw new HTTPException(400, {
      message: "A valid idempotency key is required",
    });
  const payloadHash = hashBulkPayload(payload);
  const where = and(
    eq(bulkIdempotencyTable.workspaceId, scope.workspaceId),
    eq(bulkIdempotencyTable.projectId, scope.projectId),
    eq(bulkIdempotencyTable.userId, scope.userId),
    eq(bulkIdempotencyTable.operation, scope.operation),
    eq(bulkIdempotencyTable.key, key),
  );
  const [inserted] = await tx
    .insert(bulkIdempotencyTable)
    .values({ ...scope, key, payloadHash })
    .onConflictDoNothing()
    .returning({ id: bulkIdempotencyTable.id });
  if (!inserted) {
    const [previous] = await tx
      .select()
      .from(bulkIdempotencyTable)
      .where(where)
      .limit(1);
    if (!previous)
      throw new Error("Idempotency record disappeared during replay");
    if (previous.payloadHash !== payloadHash)
      throw new HTTPException(409, {
        message: "Idempotency key was already used with a different payload",
      });
    if (previous.response === null)
      throw new Error("Idempotency record has no stored response");
    return {
      result: parseResponse(previous.response),
      events: null,
      replayed: true,
    };
  }
  const { result, events } = await execute();
  await tx
    .update(bulkIdempotencyTable)
    .set({ response: parseResponse(result) })
    .where(eq(bulkIdempotencyTable.id, inserted.id));
  return { result, events, replayed: false };
}
