import { describe, expect, it } from "vite-plus/test";
import { pagerItems } from "./pager-items";

describe("pagerItems", () => {
  it("lists every page when there are few", () => {
    expect(pagerItems(4, 2)).toEqual([1, 2, 3, 4]);
    expect(pagerItems(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("collapses far pages around the current one", () => {
    expect(pagerItems(20, 1)).toEqual([1, 2, "gap", 20]);
    expect(pagerItems(20, 10)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(pagerItems(20, 20)).toEqual([1, "gap", 19, 20]);
  });

  it("fills a gap of a single page instead of hiding it", () => {
    expect(pagerItems(20, 3)).toEqual([1, 2, 3, 4, "gap", 20]);
    expect(pagerItems(20, 18)).toEqual([1, "gap", 17, 18, 19, 20]);
  });
});
