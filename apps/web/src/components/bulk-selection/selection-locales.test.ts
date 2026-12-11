import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const directory = resolve(process.cwd(), "../../i18n");
const read = (name: string) =>
  JSON.parse(
    readFileSync(resolve(directory, `${name}.json`), "utf8"),
  ) as Record<string, unknown>;
const reference = read("en-US");
const localeNames = readdirSync(directory)
  .filter((name) => name.endsWith(".json") && name !== "schema.json")
  .map((name) => name.slice(0, -5));
const leaf = (data: unknown, key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (value, part) =>
        value && typeof value === "object"
          ? (value as Record<string, unknown>)[part]
          : undefined,
      data,
    );
function flatten(
  value: unknown,
  path: string,
  result: Record<string, string> = {},
) {
  if (typeof value === "string") result[path] = value;
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value))
      flatten(child, `${path}.${key}`, result);
  return result;
}
const plural = /_(zero|one|two|few|many|other)$/;
const roots = [
  "common.bulkCreate",
  "common.batchTask",
  "common.subtaskBatch",
  "common.parentTaskBatch",
  "tasks.advancedEdit",
];
const source: Record<string, string> = Object.assign(
  {},
  ...roots.map((root) => flatten(leaf(reference, root), root)),
);
for (const key of [
  "common.modals.createProject.tasksStepTitle",
  "common.modals.createProject.tasksStepDescription",
  "common.modals.createProject.tasksStepSkip",
  "common.modals.createProject.tasksStepStart",
  "common.modals.createProject.refreshError",
  "tasks.bulk.selectionHint",
  "tasks.bulk.rangeHint",
  "tasks.bulk.selectVisible",
  "tasks.bulk.clearSelection",
  "common.modals.createTask.titleParent",
  "common.modals.createTask.assignNeededHint",
  "tasks.popover.collaborators.emptyForSubtask",
])
  source[key] = leaf(reference, key) as string;
for (const base of ["discardTitle", "discardDescription", "discardButton"])
  for (const suffix of ["one", "other"]) {
    const key = `common.modals.createTask.${base}_${suffix}`;
    source[key] = leaf(reference, key) as string;
  }
const variables = (text: string) =>
  [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();

describe("bulk operation locales", () => {
  it.each(localeNames)(
    "has nonempty strings, matching variables and plural forms for %s",
    (name) => {
      const data = read(name);
      const categories = new Intl.PluralRules(name).resolvedOptions()
        .pluralCategories;
      for (const [key, text] of Object.entries(source)) {
        const match = key.match(plural);
        if (match && !categories.includes(match[1] as Intl.LDMLPluralRule))
          continue;
        const actual = leaf(data, key);
        expect(typeof actual, `${name}: ${key}`).toBe("string");
        expect((actual as string).trim(), `${name}: ${key}`).not.toBe("");
        expect(variables(actual as string), `${name}: ${key}`).toEqual(
          variables(text),
        );
      }
      const families = new Set(
        Object.keys(source)
          .filter((key) => plural.test(key))
          .map((key) => key.replace(plural, "")),
      );
      for (const family of families)
        for (const category of categories) {
          const key = `${family}_${category}`;
          const text = leaf(data, key);
          expect(typeof text, `${name}: ${key}`).toBe("string");
          const expected =
            source[key] ?? source[`${family}_other`] ?? source[`${family}_one`];
          expect(variables(text as string), `${name}: ${key}`).toEqual(
            variables(expected),
          );
        }
    },
  );
});
