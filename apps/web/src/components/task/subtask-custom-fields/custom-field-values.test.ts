import { describe, expect, it } from "vite-plus/test";
import {
  countEditedFields,
  customFieldPayload,
  effectiveValue,
  hasMissingRequiredField,
  parseSelection,
} from "./custom-field-values";

const fields = [
  { id: "rigor", defaultValue: "standard", required: true },
  { id: "estimate", defaultValue: null, required: false },
  { id: "notes", defaultValue: "", required: false },
];

describe("effectiveValue", () => {
  it("falls back to the default, then to an empty string", () => {
    expect(effectiveValue(fields[0] as never, {})).toBe("standard");
    expect(effectiveValue(fields[1] as never, {})).toBe("");
  });

  it("prefers an edit, even an empty one", () => {
    expect(effectiveValue(fields[0] as never, { rigor: "full" })).toBe("full");
    expect(effectiveValue(fields[0] as never, { rigor: "" })).toBe("");
  });
});

describe("customFieldPayload", () => {
  it("sends defaults and edits, and skips fields left blank", () => {
    expect(customFieldPayload(fields, { estimate: "2.5" })).toEqual([
      { fieldId: "rigor", value: "standard" },
      { fieldId: "estimate", value: "2.5" },
    ]);
  });

  it("skips a field the user cleared", () => {
    expect(customFieldPayload(fields, { rigor: "  " })).toEqual([]);
  });
});

describe("countEditedFields", () => {
  it("counts only fields that differ from their starting value", () => {
    expect(countEditedFields(fields, {})).toBe(0);
    expect(
      countEditedFields(fields, { rigor: "standard", estimate: "1" }),
    ).toBe(1);
    expect(countEditedFields(fields, { rigor: "full", estimate: "1" })).toBe(2);
  });
});

describe("hasMissingRequiredField", () => {
  it("is false while a required field keeps its default", () => {
    expect(hasMissingRequiredField(fields, {})).toBe(false);
  });

  it("is true once a required field is cleared", () => {
    expect(hasMissingRequiredField(fields, { rigor: "" })).toBe(true);
  });
});

describe("parseSelection", () => {
  it("reads a JSON array", () => {
    expect(parseSelection('["a","b"]')).toEqual(["a", "b"]);
  });

  it("falls back to comma separated values and ignores bad shapes", () => {
    expect(parseSelection("a,b")).toEqual(["a", "b"]);
    expect(parseSelection('{"a":1}')).toEqual([]);
    expect(parseSelection("")).toEqual([]);
  });
});
