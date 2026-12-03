import { describe, expect, it } from "vite-plus/test";
import {
  createProjectLabelBody,
  createWorkspaceLabelBody,
  labelScopeQuery,
  updateLabelBody,
} from "../../../apps/api/src/label/schema";

describe("label request schemas", () => {
  it("trims names and rejects empty or oversized ones", () => {
    expect(
      createProjectLabelBody.parse({ name: "  Backend ", color: "blue" }).name,
    ).toBe("Backend");
    expect(
      updateLabelBody.safeParse({ name: "   ", color: "blue" }).success,
    ).toBe(false);
    expect(
      createWorkspaceLabelBody.safeParse({
        name: "x".repeat(101),
        color: "blue",
        workspaceId: "w",
      }).success,
    ).toBe(false);
  });

  it("only accepts the known listing scopes", () => {
    expect(labelScopeQuery.parse({}).scope).toBeUndefined();
    expect(labelScopeQuery.parse({ scope: "project" }).scope).toBe("project");
    expect(labelScopeQuery.safeParse({ scope: "all" }).success).toBe(false);
  });
});
