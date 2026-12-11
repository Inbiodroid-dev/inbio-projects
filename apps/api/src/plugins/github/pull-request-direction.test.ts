import { describe, expect, it } from "vite-plus/test";
import {
  readPullRequestDirection,
  readsPullRequests,
  writesPullRequests,
} from "./pull-request-direction";

describe("pull request direction", () => {
  it("keeps existing repositories reading pull requests only", () => {
    expect(readPullRequestDirection({})).toBe("incoming");
    expect(readPullRequestDirection("not json")).toBe("incoming");
    expect(readPullRequestDirection({ pullRequestDirection: "sideways" })).toBe(
      "incoming",
    );
  });

  it.each([
    ["both", true, true],
    ["incoming", true, false],
    ["outgoing", false, true],
    ["off", false, false],
  ] as const)("%s reads %s and writes %s", (direction, reads, writes) => {
    const config = JSON.stringify({ pullRequestDirection: direction });
    expect(readsPullRequests(config)).toBe(reads);
    expect(writesPullRequests(config)).toBe(writes);
  });
});
