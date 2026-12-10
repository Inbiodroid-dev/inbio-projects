import { describe, expect, it } from "vite-plus/test";
import {
  branchTemplateError,
  generateBranchName,
  matchBranchRegex,
} from "./branch-name";

describe("branch names", () => {
  it("fills a template the way the API links it", () => {
    expect(
      generateBranchName(
        "feat/{slug}-{number}-{title}",
        "CP",
        42,
        "Odometría del robot",
      ),
    ).toBe("feat/cp-42-odometr-a-del-robot");
    expect(generateBranchName("{slug}-{number}", undefined, 1, "x")).toBe("");
  });

  it("requires {number} once and branch-safe characters", () => {
    expect(branchTemplateError("feat/{slug}-{number}-{title}")).toBeNull();
    expect(branchTemplateError(" ")).toBe("required");
    expect(branchTemplateError("feat/{slug}")).toBe("number");
    expect(branchTemplateError("{number}-{number}")).toBe("number");
    expect(branchTemplateError("feat {number}")).toBe("characters");
  });

  it("reads the task number from the first group of a custom expression", () => {
    const cimat = "^(?:feat|fix|hotfix|chore)/cp-(\\d+)";
    expect(matchBranchRegex(cimat, "feat/cp-42-odometria")).toBe(42);
    expect(matchBranchRegex(cimat, "FIX/CP-7")).toBe(7);
    expect(matchBranchRegex(cimat, "docs/cp-42")).toBeNull();
    expect(matchBranchRegex("^feat/cp-\\d+", "feat/cp-1")).toBe("invalid");
    expect(matchBranchRegex("(", "x")).toBe("invalid");
  });
});
