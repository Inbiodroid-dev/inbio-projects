/** Keep the key and payload together so callers can safely retry an execution. */
export type BulkRequest<Body extends { dryRun?: boolean }> = {
  projectId: string;
} & (
  | { body: Omit<Body, "dryRun"> & { dryRun: true }; idempotencyKey?: string }
  | {
      body: Omit<Body, "dryRun"> & { dryRun?: false };
      idempotencyKey: string;
    }
);

export function bulkHeaders(
  key: string | undefined,
  dryRun: boolean | undefined,
) {
  if (!dryRun && (!key || key.trim().length === 0 || key.trim().length > 128)) {
    throw new Error("A valid idempotency key is required for bulk execution");
  }
  return key === undefined ? {} : { "idempotency-key": key };
}
