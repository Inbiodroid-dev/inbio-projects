import type { ParentTaskGroup } from "../task-groups";

/** Parents whose title or number contains every word of the query. */
export function filterParentGroups(
  groups: ParentTaskGroup[],
  query: string,
): ParentTaskGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return groups;

  return groups.filter(({ parent }) => {
    const title = parent.title.toLowerCase();
    const number = parent.number === null ? "" : String(parent.number);
    return words.every((word) => {
      const digits = word.startsWith("#") ? word.slice(1) : word;
      if (digits === "") return true; // a lone "#" is still being typed
      return title.includes(word) || number.startsWith(digits);
    });
  });
}
