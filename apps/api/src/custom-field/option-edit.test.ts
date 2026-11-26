import { describe, expect, it } from "vite-plus/test";
import { planOptionEdit } from "./option-edit";

const keep = (value: string) => ({ originalValue: value, value });

function failure(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    return (error as { status: number; message: string }) ?? null;
  }
  throw new Error("Expected the call to throw");
}

describe("planOptionEdit", () => {
  it("rejects fields that are not selection fields", () => {
    const error = failure(() => planOptionEdit("text", [], []));
    expect(error.status).toBe(400);
  });

  it("renames an option and rewrites stored dropdown values", () => {
    const plan = planOptionEdit(
      "dropdown",
      ["light", "full"],
      [{ originalValue: "light", value: "ligero" }, keep("full")],
    );

    expect(plan.options).toEqual(["ligero", "full"]);
    expect(plan.needsMigration).toBe(true);
    expect(plan.replace("light")).toBe("ligero");
    expect(plan.replace("full")).toBe("full");
  });

  it("leaves empty and null values untouched", () => {
    const plan = planOptionEdit("dropdown", ["a"], [keep("a")]);

    expect(plan.replace(null)).toBeNull();
    expect(plan.replace("")).toBe("");
    expect(plan.replace("  ")).toBe("  ");
  });

  it("does not need a migration when only adding options", () => {
    const plan = planOptionEdit("dropdown", ["a"], [keep("a"), { value: "b" }]);

    expect(plan.options).toEqual(["a", "b"]);
    expect(plan.needsMigration).toBe(false);
  });

  it("swaps two names without chaining the replacements", () => {
    const plan = planOptionEdit(
      "dropdown",
      ["a", "b"],
      [
        { originalValue: "a", value: "b" },
        { originalValue: "b", value: "a" },
      ],
    );

    expect(plan.replace("a")).toBe("b");
    expect(plan.replace("b")).toBe("a");
  });

  it("matches older dropdown values that carry stray whitespace", () => {
    const plan = planOptionEdit(
      "dropdown",
      ["a"],
      [{ originalValue: "a", value: "alpha" }],
    );

    expect(plan.replace(" a ")).toBe("alpha");
  });

  it("refuses to remove an option that a value still uses", () => {
    const plan = planOptionEdit("dropdown", ["a", "b"], [keep("a")]);

    expect(plan.needsMigration).toBe(true);
    expect(plan.replace("a")).toBe("a");
    const error = failure(() => plan.replace("b"));
    expect(error.status).toBe(400);
    expect(error.message).toContain("Cannot remove an option");
  });

  it("rewrites every entry of a multiselect value", () => {
    const plan = planOptionEdit(
      "multiselect",
      ["a", "b", "c"],
      [{ originalValue: "a", value: "x" }, keep("b"), keep("c")],
    );

    expect(plan.replace('["a","c"]')).toBe('["x","c"]');
    expect(plan.replace("[]")).toBe("[]");
  });

  it("rejects a multiselect value that is not a JSON array of strings", () => {
    const plan = planOptionEdit(
      "multiselect",
      ["a", "b"],
      [keep("a"), keep("b")],
    );

    expect(failure(() => plan.replace("not json")).status).toBe(400);
    expect(failure(() => plan.replace('{"a":1}')).status).toBe(400);
    expect(failure(() => plan.replace("[1]")).status).toBe(400);
  });

  it("rejects unknown, repeated or duplicate options", () => {
    expect(
      failure(() =>
        planOptionEdit("dropdown", ["a"], [{ originalValue: "z", value: "z" }]),
      ).status,
    ).toBe(400);
    expect(
      failure(() => planOptionEdit("dropdown", ["a"], [keep("a"), keep("a")]))
        .status,
    ).toBe(400);
    expect(
      failure(() =>
        planOptionEdit("dropdown", ["a"], [keep("a"), { value: "a" }]),
      ).status,
    ).toBe(400);
  });

  it("requires at least one option, or two for a multiselect", () => {
    expect(failure(() => planOptionEdit("dropdown", ["a"], [])).status).toBe(
      400,
    );
    expect(
      failure(() => planOptionEdit("multiselect", ["a", "b"], [keep("a")]))
        .status,
    ).toBe(400);
  });
});
