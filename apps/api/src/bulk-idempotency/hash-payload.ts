import { createHash } from "node:crypto";

function sortObjects(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObjects);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, sortObjects(item)]),
    );
  }
  return value;
}

/** Hash the JSON representation of a validated payload, preserving array order. */
export function hashBulkPayload(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (json === undefined)
    throw new Error("Bulk payload must be JSON serializable");
  return createHash("sha256")
    .update(JSON.stringify(sortObjects(JSON.parse(json))))
    .digest("hex");
}
