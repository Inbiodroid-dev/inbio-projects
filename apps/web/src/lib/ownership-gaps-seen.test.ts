import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  hasSeenOwnershipGaps,
  markOwnershipGapsSeen,
  ownershipGapsSeenKey,
} from "./ownership-gaps-seen";

describe("ownership gaps notice", () => {
  beforeEach(() => window.localStorage.clear());

  it("is keyed by person and workspace", () => {
    expect(ownershipGapsSeenKey("u1", "w1")).not.toBe(
      ownershipGapsSeenKey("u2", "w1"),
    );
    expect(ownershipGapsSeenKey("u1", "w1")).not.toBe(
      ownershipGapsSeenKey("u1", "w2"),
    );
  });

  it("has no key until both ids are known", () => {
    expect(ownershipGapsSeenKey(undefined, "w1")).toBeNull();
    expect(ownershipGapsSeenKey("u1", undefined)).toBeNull();
  });

  it("remembers that it was seen", () => {
    const key = ownershipGapsSeenKey("u1", "w1") as string;
    expect(hasSeenOwnershipGaps(key)).toBe(false);
    markOwnershipGapsSeen(key);
    expect(hasSeenOwnershipGaps(key)).toBe(true);
    expect(
      hasSeenOwnershipGaps(ownershipGapsSeenKey("u1", "w2") as string),
    ).toBe(false);
  });
});
