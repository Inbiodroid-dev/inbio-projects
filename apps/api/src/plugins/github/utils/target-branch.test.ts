import { describe, expect, it } from "vite-plus/test";
import { targetsConfiguredBranch } from "./target-branch";

describe("targetsConfiguredBranch", () => {
  it("counts every base when no target branch is set", () => {
    expect(targetsConfiguredBranch({}, "main")).toBe(true);
    expect(targetsConfiguredBranch({ targetBranch: "  " }, "main")).toBe(true);
  });

  it("counts only pull requests into the target branch", () => {
    expect(
      targetsConfiguredBranch({ targetBranch: "develop" }, "develop"),
    ).toBe(true);
    expect(targetsConfiguredBranch({ targetBranch: "develop" }, "main")).toBe(
      false,
    );
  });

  it("counts a link recorded before bases were stored", () => {
    expect(
      targetsConfiguredBranch({ targetBranch: "develop" }, undefined),
    ).toBe(true);
  });
});
