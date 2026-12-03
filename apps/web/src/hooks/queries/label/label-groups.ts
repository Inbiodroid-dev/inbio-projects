import { localeCompareSort } from "@/lib/format";

type Named = { name: string };

export function sortLabels<T extends Named>(labels: T[], locale: string) {
  return [...labels].sort((a, b) => localeCompareSort(a.name, b.name, locale));
}

/** Both scopes as one list, for pickers that treat labels by name. */
export function flattenScopedLabels<T extends Named>(
  scoped: { project: T[]; workspace: T[] },
  locale: string,
) {
  return sortLabels([...scoped.project, ...scoped.workspace], locale);
}
