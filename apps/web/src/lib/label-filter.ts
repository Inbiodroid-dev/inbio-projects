type Label = { id: string; name: string };

/**
 * A task's labels are per-task copies of a project or workspace label, tied to
 * it by name (renames and recolors propagate by name), so filtering by a
 * catalog label's id has to compare names. A selected id that is itself a
 * task's copy still matches.
 */
export function hasSelectedLabel(
  taskLabels: ReadonlyArray<Label>,
  selectedIds: ReadonlyArray<string>,
  catalog: ReadonlyArray<Label>,
) {
  const names = new Set(
    catalog
      .filter((label) => selectedIds.includes(label.id))
      .map((label) => label.name),
  );
  return taskLabels.some(
    (label) => selectedIds.includes(label.id) || names.has(label.name),
  );
}
