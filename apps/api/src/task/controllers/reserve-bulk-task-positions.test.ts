import { describe, expect, it, vi } from "vite-plus/test";
import type db from "../../database";
import { MAX_TASK_POSITION } from "./next-task-position";
import {
  groupBulkPositionTasks,
  reserveBulkTaskPositions,
} from "./reserve-bulk-task-positions";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
function transaction(ranges: Array<{ maximum: number | null; total: number }>) {
  const where = vi.fn();
  for (const range of ranges) where.mockResolvedValueOnce([range]);
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  const execute = vi.fn().mockResolvedValue(undefined);
  return {
    tx: { select, execute } as unknown as Transaction,
    select,
    where,
    execute,
  };
}

describe("reserveBulkTaskPositions", () => {
  it("groups physical columns and virtual statuses separately in input order", () => {
    expect(
      groupBulkPositionTasks([
        { status: "todo", columnId: "c" },
        { status: "planned", columnId: null },
        { status: "todo", columnId: "c" },
        { status: "archived", columnId: null },
      ]).map((group) => group.indexes),
    ).toEqual([[0, 2], [1], [3]]);
  });
  it("returns consecutive positions in input order with one query per scope", async () => {
    const fake = transaction([
      { maximum: 5, total: 3 },
      { maximum: null, total: 0 },
    ]);
    const result = await reserveBulkTaskPositions(fake.tx, "p", [
      { status: "todo", columnId: "c" },
      { status: "planned", columnId: null },
      { status: "todo", columnId: "c" },
    ]);
    expect(result).toEqual([6, 1, 7]);
    expect(fake.select).toHaveBeenCalledTimes(2);
    expect(fake.execute).not.toHaveBeenCalled();
  });
  it("accepts positions at the capacity boundary", async () => {
    const fake = transaction([{ maximum: MAX_TASK_POSITION - 2, total: 10 }]);
    expect(
      await reserveBulkTaskPositions(fake.tx, "p", [
        { status: "planned", columnId: null },
        { status: "planned", columnId: null },
      ]),
    ).toEqual([MAX_TASK_POSITION - 1, MAX_TASK_POSITION]);
    expect(fake.execute).not.toHaveBeenCalled();
  });
  it("repairs positions when a whole batch does not fit", async () => {
    const fake = transaction([{ maximum: MAX_TASK_POSITION - 1, total: 2 }]);
    expect(
      await reserveBulkTaskPositions(fake.tx, "p", [
        { status: "planned", columnId: null },
        { status: "planned", columnId: null },
      ]),
    ).toEqual([3, 4]);
    expect(fake.execute).toHaveBeenCalledTimes(1);
  });
  it("checks a repairable dry run without issuing repair writes", async () => {
    const fake = transaction([{ maximum: MAX_TASK_POSITION, total: 2 }]);
    expect(
      await reserveBulkTaskPositions(
        fake.tx,
        "p",
        [{ status: "todo", columnId: "c" }],
        { dryRun: true },
      ),
    ).toEqual([3]);
    expect(fake.execute).not.toHaveBeenCalled();
  });
  it("rejects insufficient capacity in a dry run without writing", async () => {
    const fake = transaction([
      { maximum: MAX_TASK_POSITION, total: MAX_TASK_POSITION },
    ]);
    await expect(
      reserveBulkTaskPositions(
        fake.tx,
        "p",
        [{ status: "todo", columnId: "c" }],
        { dryRun: true },
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(fake.execute).not.toHaveBeenCalled();
  });
  it("rejects insufficient capacity without repairing", async () => {
    const fake = transaction([
      { maximum: MAX_TASK_POSITION, total: MAX_TASK_POSITION - 1 },
    ]);
    await expect(
      reserveBulkTaskPositions(fake.tx, "p", [
        { status: "planned", columnId: null },
        { status: "planned", columnId: null },
      ]),
    ).rejects.toMatchObject({
      status: 409,
      message: "Task column has reached its capacity",
    });
    expect(fake.execute).not.toHaveBeenCalled();
  });
  it("does not query for an empty batch", async () => {
    const fake = transaction([]);
    expect(await reserveBulkTaskPositions(fake.tx, "p", [])).toEqual([]);
    expect(fake.select).not.toHaveBeenCalled();
  });
});
