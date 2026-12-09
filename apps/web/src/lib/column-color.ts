import columnColors, {
  CUSTOM_COLUMN_COLOR_KEYS,
  DEFAULT_COLUMN_COLOR_KEYS,
} from "@/constants/column-colors";

const HEX_COLOR = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const FALLBACK = "gray";

type ColorColumn = { slug: string; color?: string | null; isFinal: boolean };

function resolve(value: string): string | null {
  const mapped = columnColors.find((color) => color.value === value);
  if (mapped) return mapped.color;
  return HEX_COLOR.test(value) ? value : null;
}

function keyColor(key: string) {
  return (
    columnColors.find((color) => color.value === key) ??
    columnColors.find((color) => color.value === FALLBACK)!
  ).color;
}

/**
 * The color of a status: the one stored on the column, else the default for
 * the well-known statuses, else a stable one by position among the custom
 * statuses so two of them never look the same.
 */
export function getColumnColor(
  column: ColorColumn,
  columns: ColorColumn[],
): string {
  const stored = column.color ? resolve(column.color) : null;
  if (stored) return stored;

  const known = Object.hasOwn(DEFAULT_COLUMN_COLOR_KEYS, column.slug)
    ? DEFAULT_COLUMN_COLOR_KEYS[column.slug]
    : undefined;
  if (known) return keyColor(known);
  if (column.isFinal) return keyColor("green");

  const customIndex = columns
    .filter(
      (candidate) =>
        !candidate.isFinal &&
        !Object.hasOwn(DEFAULT_COLUMN_COLOR_KEYS, candidate.slug),
    )
    .findIndex((candidate) => candidate.slug === column.slug);
  if (customIndex < 0) return keyColor(FALLBACK);
  return keyColor(
    CUSTOM_COLUMN_COLOR_KEYS[customIndex % CUSTOM_COLUMN_COLOR_KEYS.length],
  );
}
