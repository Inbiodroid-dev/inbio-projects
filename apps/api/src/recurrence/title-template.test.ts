import { describe, expect, it } from "vite-plus/test";
import { renderTitle, unknownPlaceholders } from "./title-template";

describe("title template", () => {
  it("fills the date and count placeholders", () => {
    expect(
      renderTitle(
        "Inventory {YYYY}-{MM}-{DD} (week {WW}, #{n})",
        new Date("2026-12-31T12:00:00Z"),
        "UTC",
        7,
      ),
    ).toBe("Inventory 2026-12-31 (week 53, #7)");
  });
  it("uses the local date, not the UTC one", () => {
    expect(
      renderTitle(
        "{DD}",
        new Date("2026-03-01T02:00:00Z"),
        "America/Mexico_City",
        1,
      ),
    ).toBe("28");
  });
  it("leaves a title without placeholders and unknown ones untouched", () => {
    const date = new Date("2026-01-01T00:00:00Z");
    expect(renderTitle("Check stock", date, "UTC", 1)).toBe("Check stock");
    expect(renderTitle("Check {foo}", date, "UTC", 1)).toBe("Check {foo}");
  });
  it("lists the unknown placeholders for validation", () => {
    expect(unknownPlaceholders("A {YYYY} {foo} {n} {bar}")).toEqual([
      "foo",
      "bar",
    ]);
    expect(unknownPlaceholders("Plain")).toEqual([]);
  });
});
