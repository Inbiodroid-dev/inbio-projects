import { HTTPException } from "hono/http-exception";

export type OptionEdit = { originalValue?: string; value: string };

export type OptionEditPlan = {
  options: string[];
  // True when an option was renamed or removed, so stored values must be rechecked.
  needsMigration: boolean;
  // Maps a stored value (or default) to its new text; throws if it uses a removed option.
  replace: (stored: string | null) => string | null;
};

function badRequest(message: string): never {
  throw new HTTPException(400, { message });
}

/**
 * Plans an edit of a dropdown or multiselect field's options. An option with
 * `originalValue` keeps its identity (so a rename carries over the task
 * selections); an option without it is new. Existing options missing from the
 * request are removed, which is only allowed while nothing uses them.
 */
export function planOptionEdit(
  type: string,
  oldOptions: string[],
  edits: OptionEdit[],
): OptionEditPlan {
  if (type !== "dropdown" && type !== "multiselect") {
    badRequest("Only selection fields have options");
  }

  const originals = edits.flatMap((edit) =>
    edit.originalValue === undefined ? [] : [edit.originalValue],
  );
  if (
    new Set(originals).size !== originals.length ||
    originals.some((original) => !oldOptions.includes(original))
  ) {
    badRequest("Invalid original options");
  }

  const options = edits.map((edit) => edit.value);
  if (new Set(options).size !== options.length) {
    badRequest("Option names must be unique");
  }
  if (options.length < (type === "multiselect" ? 2 : 1)) {
    badRequest("Not enough options for this field type");
  }

  const replacements = new Map(
    edits.flatMap((edit) =>
      edit.originalValue === undefined
        ? []
        : [[edit.originalValue, edit.value] as const],
    ),
  );

  const replaceOne = (selected: string) => {
    const replacement = replacements.get(selected);
    if (replacement === undefined) {
      badRequest("Cannot remove an option used by a task or the default value");
    }
    return replacement;
  };

  const replace = (stored: string | null): string | null => {
    if (stored === null || stored.trim() === "") return stored;

    if (type === "dropdown") {
      // Older dropdown values may carry stray whitespace around the option.
      const original = oldOptions.includes(stored)
        ? stored
        : oldOptions.find((option) => option.trim() === stored.trim());
      return replaceOne(original ?? stored);
    }

    let selected: unknown;
    try {
      selected = JSON.parse(stored);
    } catch {
      badRequest("An existing selection is invalid");
    }
    if (
      !Array.isArray(selected) ||
      selected.some((item) => typeof item !== "string")
    ) {
      badRequest("An existing selection is invalid");
    }
    return JSON.stringify(selected.map(replaceOne));
  };

  return {
    options,
    needsMigration: oldOptions.some(
      (option) => replacements.get(option) !== option,
    ),
    replace,
  };
}
