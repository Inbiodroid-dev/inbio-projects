import { describe, expect, it } from "vite-plus/test";
import { chunks } from "./bulk-chunks";

describe("bulk statement chunks", () => {
  it("preserves input order and bounds each statement", () => {
    const rows = Array.from({ length: 1001 }, (_, index) => index);
    const result = chunks(rows);
    expect(result.map((chunk) => chunk.length)).toEqual([500, 500, 1]);
    expect(result.flat()).toEqual(rows);
    expect(chunks([])).toEqual([]);
  });
});
