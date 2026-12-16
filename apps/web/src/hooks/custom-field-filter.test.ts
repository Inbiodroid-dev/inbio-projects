import { describe, expect, it } from "vite-plus/test";
import { matchesCustomFieldValue } from "./custom-field-filter";

describe("custom field filtering", () => {
  it.each(["hello", "42", "2026-12-16", "true", "false", "choice"])(
    "matches scalar value %s",
    (value) => {
      expect(matchesCustomFieldValue(value, [value])).toBe(true);
      expect(matchesCustomFieldValue(value, ["other"])).toBe(false);
    },
  );
  it("matches any individual option in a multiple selection", () => {
    expect(matchesCustomFieldValue('["2025","2024"]', ["2024"])).toBe(true);
    expect(matchesCustomFieldValue('["2025","2024"]', ["2023"])).toBe(false);
    expect(matchesCustomFieldValue("[]", ["2024"])).toBe(false);
  });
  it("excludes missing values when a filter is active", () => {
    expect(matchesCustomFieldValue(null, ["true"])).toBe(false);
    expect(matchesCustomFieldValue("", ["true"])).toBe(false);
    expect(matchesCustomFieldValue(null, [])).toBe(true);
  });
});
