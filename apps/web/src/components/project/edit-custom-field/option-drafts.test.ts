import { describe, expect, it } from "vite-plus/test";
import {
  buildUpdateBody,
  draftsFromField,
  isRenamed,
  newOptionDraft,
  validateEdit,
} from "./option-drafts";

const UPDATED_AT = "2026-11-26T18:00:00.000Z";

const dropdown = {
  type: "dropdown" as const,
  name: "Rigor",
  options: ["light", "full"],
  updatedAt: UPDATED_AT,
};

const text = {
  type: "text" as const,
  name: "Notes",
  options: null,
  updatedAt: UPDATED_AT,
};

describe("draftsFromField", () => {
  it("keeps the saved text as the original value of each option", () => {
    expect(draftsFromField(dropdown)).toEqual([
      { id: "existing-0", originalValue: "light", value: "light" },
      { id: "existing-1", originalValue: "full", value: "full" },
    ]);
  });

  it("returns no drafts for a field without options", () => {
    expect(draftsFromField(text)).toEqual([]);
  });
});

describe("newOptionDraft", () => {
  it("creates distinct empty drafts that have no original value", () => {
    const first = newOptionDraft();
    const second = newOptionDraft();

    expect(first.id).not.toBe(second.id);
    expect(first).toMatchObject({ value: "" });
    expect(first.originalValue).toBeUndefined();
  });
});

describe("isRenamed", () => {
  it("is true only when an existing option's text changed", () => {
    expect(isRenamed({ id: "a", originalValue: "x", value: "y" })).toBe(true);
    expect(isRenamed({ id: "a", originalValue: "x", value: " x " })).toBe(
      false,
    );
    expect(isRenamed({ id: "a", value: "new" })).toBe(false);
  });
});

describe("validateEdit", () => {
  it("accepts an unchanged field", () => {
    expect(validateEdit(dropdown, "Rigor", draftsFromField(dropdown))).toEqual(
      {},
    );
  });

  it("requires a name", () => {
    expect(validateEdit(text, "   ", [])).toEqual({ name: "nameRequired" });
  });

  it("rejects empty and duplicate options", () => {
    const drafts = draftsFromField(dropdown);

    expect(
      validateEdit(dropdown, "Rigor", [...drafts, { id: "n", value: " " }]),
    ).toEqual({ options: "optionEmpty" });
    expect(
      validateEdit(dropdown, "Rigor", [
        ...drafts,
        { id: "n", value: "light " },
      ]),
    ).toEqual({ options: "optionDuplicate" });
  });

  it("needs one option for a dropdown and two for a multiselect", () => {
    expect(validateEdit(dropdown, "Rigor", [])).toEqual({
      options: "minOptions",
    });
    expect(
      validateEdit({ type: "multiselect" }, "Tags", [
        { id: "a", value: "one" },
      ]),
    ).toEqual({ options: "minOptions" });
  });

  it("ignores options for fields that have none", () => {
    expect(validateEdit(text, "Notes", [])).toEqual({});
  });
});

describe("buildUpdateBody", () => {
  it("returns null when nothing changed", () => {
    expect(
      buildUpdateBody(dropdown, "Rigor", draftsFromField(dropdown)),
    ).toBeNull();
    expect(buildUpdateBody(text, " Notes ", [])).toBeNull();
  });

  it("sends only the name when only the name changed", () => {
    expect(
      buildUpdateBody(dropdown, " Rigor level ", draftsFromField(dropdown)),
    ).toEqual({ name: "Rigor level", updatedAt: UPDATED_AT });
  });

  it("sends the whole option list, naming the original of each kept option", () => {
    const [light, full] = draftsFromField(dropdown);

    expect(
      buildUpdateBody(dropdown, "Rigor", [
        { ...(light as object), value: " ligero " } as never,
        full as never,
        { id: "n", value: "estándar" },
      ]),
    ).toEqual({
      options: [
        { originalValue: "light", value: "ligero" },
        { originalValue: "full", value: "full" },
        { value: "estándar" },
      ],
      updatedAt: UPDATED_AT,
    });
  });

  it("treats a removed option as a change", () => {
    const [light] = draftsFromField(dropdown);

    expect(buildUpdateBody(dropdown, "Rigor", [light as never])).toEqual({
      options: [{ originalValue: "light", value: "light" }],
      updatedAt: UPDATED_AT,
    });
  });

  it("treats a swapped order as a change", () => {
    const [light, full] = draftsFromField(dropdown);

    expect(
      buildUpdateBody(dropdown, "Rigor", [full as never, light as never]),
    ).toMatchObject({ options: [{ value: "full" }, { value: "light" }] });
  });

  it("never sends options for a field that has none", () => {
    expect(buildUpdateBody(text, "Renamed", [])).toEqual({
      name: "Renamed",
      updatedAt: UPDATED_AT,
    });
  });
});
