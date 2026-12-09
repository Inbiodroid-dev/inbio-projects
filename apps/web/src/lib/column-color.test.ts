import { describe, expect, it } from "vite-plus/test";
import columnColors from "@/constants/column-colors";
import { getColumnColor } from "./column-color";

const paletteColor = (key: string) =>
  columnColors.find((color) => color.value === key)!.color;

const column = (
  slug: string,
  color: string | null = null,
  isFinal = false,
) => ({
  slug,
  color,
  isFinal,
});

describe("getColumnColor", () => {
  const columns = [
    column("to-do"),
    column("in-progress"),
    column("in-review"),
    column("done", null, true),
  ];

  it("gives each well-known status its own meaning-based color", () => {
    const colors = columns.map((c) => getColumnColor(c, columns));
    expect(new Set(colors).size).toBe(4);
    expect(colors[3]).toBe(paletteColor("green"));
    expect(colors[0]).toBe(paletteColor("gray"));
  });

  it("prefers the stored color, as a palette key or a hex value", () => {
    expect(getColumnColor(column("to-do", "red"), columns)).toBe(
      paletteColor("red"),
    );
    expect(getColumnColor(column("to-do", "#112233"), columns)).toBe("#112233");
  });

  it("ignores a stored value it cannot use", () => {
    expect(getColumnColor(column("to-do", "not-a-color"), columns)).toBe(
      paletteColor("gray"),
    );
  });

  it("separates custom statuses and keeps final ones green", () => {
    const custom = [
      column("backlog"),
      column("qa"),
      column("shipped", null, true),
    ];
    const [a, b, c] = custom.map((col) => getColumnColor(col, custom));
    expect(a).not.toBe(b);
    expect(c).toBe(paletteColor("green"));
  });
});
