import { describe, expect, it } from "vite-plus/test";
import { hashBulkPayload } from "./hash-payload";

describe("hashBulkPayload", () => {
  it("ignores object key order recursively and preserves array order", () => {
    expect(hashBulkPayload({ b: [{ y: 2, x: 1 }], a: 1 })).toBe(
      hashBulkPayload({ a: 1, b: [{ x: 1, y: 2 }] }),
    );
    expect(hashBulkPayload({ tasks: [1, 2] })).not.toBe(
      hashBulkPayload({ tasks: [2, 1] }),
    );
  });
  it("uses JSON semantics for dates and omitted optional properties", () => {
    expect(
      hashBulkPayload({
        date: new Date("2024-01-01T00:00:00Z"),
        optional: undefined,
      }),
    ).toBe(hashBulkPayload({ date: "2024-01-01T00:00:00.000Z" }));
  });
});
