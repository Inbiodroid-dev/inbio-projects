import { describe, expect, it, vi } from "vite-plus/test";
import type db from "../../database";
import { validateBulkTaskNumbers } from "./validate-bulk-task-numbers";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
function transaction(existing: { id: string }[] = []) {
  const limit = vi.fn().mockResolvedValue(existing);
  const where = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  return { tx: { select } as unknown as Transaction, select };
}

describe("bulk task number capacity", () => {
  it("accepts the final available number", async () => {
    const fake = transaction();
    await expect(
      validateBulkTaskNumbers(fake.tx, "p", 2_147_483_646, 1),
    ).resolves.toBeUndefined();
    expect(fake.select).toHaveBeenCalledTimes(1);
  });
  it.each([
    [2_147_483_647, 1],
    [2_147_483_646, 2],
    [-1, 1],
  ])("rejects an invalid range before querying", async (last, count) => {
    const fake = transaction();
    await expect(
      validateBulkTaskNumbers(fake.tx, "p", last, count),
    ).rejects.toMatchObject({ status: 409 });
    expect(fake.select).not.toHaveBeenCalled();
  });
  it("rejects a range already occupied by an existing task", async () => {
    const fake = transaction([{ id: "existing" }]);
    await expect(
      validateBulkTaskNumbers(fake.tx, "p", 1, 2),
    ).rejects.toMatchObject({
      status: 409,
      message: "Project task number counter conflicts with existing tasks",
    });
  });
});
