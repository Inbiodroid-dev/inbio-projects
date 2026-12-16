/** Compare a stored scalar or serialized multiple selection with selected options. */
export function matchesCustomFieldValue(
  value: string | null | undefined,
  selected: string[],
): boolean {
  if (selected.length === 0) return true;
  if (value == null || value === "") return false;
  if (value.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed))
        return parsed.some(
          (item) => typeof item === "string" && selected.includes(item),
        );
    } catch {
      // Treat malformed or ordinary text as a scalar.
    }
  }
  return selected.includes(value);
}
