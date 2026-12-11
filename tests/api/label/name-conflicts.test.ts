import { describe, expect, it } from "vite-plus/test";
import {
  labelNameKey,
  normalizeLabelName,
} from "../../../apps/api/src/label/name";
import {
  assertNoScopeConflict,
  assertRenameAllowed,
  type LabelRow,
  resolveCreateName,
} from "../../../apps/api/src/label/name-conflicts";

function label(id: string, projectId: string | null, name = "Backend") {
  return { id, projectId, name } as LabelRow;
}

function conflictOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    return error as { status: number; code: string; conflicts: unknown };
  }
  return undefined;
}

describe("label names", () => {
  it("trims names and compares them ignoring case", () => {
    expect(normalizeLabelName("  Backend ")).toBe("Backend");
    expect(labelNameKey("  BackEnd ")).toBe("backend");
  });
});

describe("label name conflicts", () => {
  it("lets a project label coexist with same-named labels of other projects", () => {
    expect(() =>
      assertNoScopeConflict([label("a", "project-b")], "project-a"),
    ).not.toThrow();
  });

  it("makes the workspace label win over a project label", () => {
    const error = conflictOf(() =>
      assertNoScopeConflict([label("w", null)], "project-a"),
    );
    expect(error).toMatchObject({
      status: 409,
      code: "LABEL_NAME_CONFLICT",
      conflicts: [{ labelId: "w", projectId: null }],
    });
  });

  it("lists the projects that block a workspace label", () => {
    const error = conflictOf(() =>
      assertNoScopeConflict(
        [label("a", "project-a"), label("b", "project-b")],
        null,
      ),
    );
    expect(error).toMatchObject({
      status: 409,
      conflicts: [
        { labelId: "a", projectId: "project-a" },
        { labelId: "b", projectId: "project-b" },
      ],
    });
  });

  it("reuses the label of the same scope when creating", () => {
    const own = label("own", "project-a");
    expect(resolveCreateName([own, label("x", "project-b")], "project-a")).toBe(
      own,
    );
    const shared = label("w", null);
    expect(resolveCreateName([shared], null)).toBe(shared);
    expect(resolveCreateName([], "project-a")).toBeUndefined();
  });

  it("rejects a rename onto any other label but allows keeping its own name", () => {
    expect(() =>
      assertRenameAllowed([label("self", "project-a")], "project-a", "self"),
    ).not.toThrow();
    expect(
      conflictOf(() =>
        assertRenameAllowed(
          [label("self", "project-a"), label("other", "project-a")],
          "project-a",
          "self",
        ),
      ),
    ).toMatchObject({ status: 409, code: "LABEL_NAME_CONFLICT" });
    expect(
      conflictOf(() =>
        assertRenameAllowed([label("w", null)], "project-a", "self"),
      ),
    ).toMatchObject({ status: 409 });
  });
});
