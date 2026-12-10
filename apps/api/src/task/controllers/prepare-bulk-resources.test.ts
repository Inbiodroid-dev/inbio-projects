import { describe, expect, it } from "vite-plus/test";
import type { customFieldDefinitionTable } from "../../database/schema";
import { bulkCreateTaskItem } from "../schema";
import { prepareBulkCustomFields } from "./prepare-bulk-custom-fields";
import { prepareBulkTasks } from "./prepare-bulk-tasks";
import {
  selectBulkDraftAssets,
  validateBulkAssets,
  validateBulkLabels,
  validateBulkLabelNames,
  validateBulkParents,
} from "./prepare-bulk-resources";

function definition(
  overrides: Partial<typeof customFieldDefinitionTable.$inferSelect> = {},
): typeof customFieldDefinitionTable.$inferSelect {
  return {
    id: "f",
    projectId: "p",
    name: "Field",
    type: "text",
    required: false,
    defaultValue: null,
    options: null,
    position: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}
function task(
  clientId: string,
  description = "",
  draftAssetIds: string[] = [],
) {
  return bulkCreateTaskItem.parse({
    clientId,
    title: clientId,
    status: "to-do",
    priority: "low",
    description,
    draftAssetIds,
  });
}

describe("bulk custom fields", () => {
  it("applies only missing required defaults and trims after validation", () => {
    const fields = [
      definition({ required: true, defaultValue: " default " }),
      definition({ id: "optional", defaultValue: "ignored" }),
    ];
    expect(prepareBulkCustomFields(fields)).toEqual([
      { fieldId: "f", value: "default" },
    ]);
    expect(
      prepareBulkCustomFields(fields, [{ fieldId: "f", value: " explicit " }]),
    ).toEqual([{ fieldId: "f", value: "explicit" }]);
  });
  it("rejects explicitly empty required values even with a default", () => {
    expect(() =>
      prepareBulkCustomFields(
        [definition({ required: true, defaultValue: "x" })],
        [{ fieldId: "f", value: " " }],
      ),
    ).toThrow('Custom field "Field" is required');
  });
  it("rejects missing required values and foreign or duplicate fields", () => {
    expect(() =>
      prepareBulkCustomFields([definition({ required: true })]),
    ).toThrow('Custom field "Field" is required');
    expect(() =>
      prepareBulkCustomFields([], [{ fieldId: "f", value: "x" }]),
    ).toThrow("does not belong");
    expect(() =>
      prepareBulkCustomFields(
        [definition()],
        [
          { fieldId: "f", value: "x" },
          { fieldId: "f", value: "y" },
        ],
      ),
    ).toThrow("Duplicate custom field");
  });
  it("validates types and options before trimming", () => {
    expect(() =>
      prepareBulkCustomFields(
        [definition({ type: "boolean" })],
        [{ fieldId: "f", value: " true " }],
      ),
    ).toThrow('expects "true" or "false"');
    expect(() =>
      prepareBulkCustomFields(
        [definition({ type: "dropdown", options: ["a"] })],
        [{ fieldId: "f", value: "b" }],
      ),
    ).toThrow("expects one of");
    expect(() =>
      prepareBulkCustomFields(
        [definition({ type: "multiselect", required: true })],
        [{ fieldId: "f", value: "[]" }],
      ),
    ).toThrow("required");
  });
});

describe("bulk resources", () => {
  it("selects only draft IDs referenced in each description", () => {
    const tasks = prepareBulkTasks([
      task("a", "/api/asset/abc", ["abc", "unused"]),
    ]);
    expect(selectBulkDraftAssets(tasks).get("a")).toEqual(["abc"]);
  });
  it("rejects the same referenced draft in different tasks", () => {
    const tasks = prepareBulkTasks([
      task("a", "/api/asset/abc", ["abc"]),
      task("b", "/api/asset/abc", ["abc"]),
    ]);
    expect(() => selectBulkDraftAssets(tasks)).toThrow("multiple tasks");
  });
  it("accepts root labels and rejects missing, foreign, assigned or deleting labels", () => {
    const label = {
      id: "l",
      name: "Label",
      color: "red",
      workspaceId: "w",
      projectId: null,
      taskId: null,
      deletionStartedAt: null,
    };
    expect(validateBulkLabels(["l"], [label], "w", "p").get("l")).toEqual(
      label,
    );
    expect(() => validateBulkLabels(["missing"], [label], "w", "p")).toThrow(
      "unavailable",
    );
    expect(() =>
      validateBulkLabels(["l"], [{ ...label, workspaceId: "other" }], "w", "p"),
    ).toThrow("unavailable");
    expect(() =>
      validateBulkLabels(["l"], [{ ...label, taskId: "t" }], "w", "p"),
    ).toThrow("unavailable");
    expect(() =>
      validateBulkLabels(
        ["l"],
        [{ ...label, deletionStartedAt: new Date() }],
        "w",
        "p",
      ),
    ).toThrow("being deleted");
  });
  it("only accepts project labels of the project being written", () => {
    const label = {
      id: "l",
      name: "Label",
      color: "red",
      workspaceId: "w",
      projectId: "p",
      taskId: null,
      deletionStartedAt: null,
    };
    expect(validateBulkLabels(["l"], [label], "w", "p").get("l")).toEqual(
      label,
    );
    expect(() =>
      validateBulkLabels(["l"], [{ ...label, projectId: "other" }], "w", "p"),
    ).toThrow("belongs to another project");
  });
  it("checks draft existence, project, owner, surface and claim state", () => {
    const asset = {
      id: "a",
      projectId: "p",
      createdBy: "u",
      surface: "draft",
      taskId: null,
    };
    expect(() => validateBulkAssets(["a"], [asset], "p", "u")).not.toThrow();
    for (const invalid of [
      [],
      [{ ...asset, projectId: "other" }],
      [{ ...asset, createdBy: "other" }],
      [{ ...asset, surface: "description" }],
      [{ ...asset, taskId: "t" }],
    ])
      expect(() => validateBulkAssets(["a"], invalid, "p", "u")).toThrow(
        "unavailable",
      );
  });
  it("rejects missing, foreign project and subtask parents", () => {
    const parent = {
      id: "t",
      projectId: "p",
      userId: "u",
      integrationId: null,
    };
    expect(
      validateBulkParents(["t"], [parent], new Set(), "p").get("t"),
    ).toEqual(parent);
    expect(() =>
      validateBulkParents(["missing"], [parent], new Set(), "p"),
    ).toThrow("not found");
    expect(() =>
      validateBulkParents(
        ["t"],
        [{ ...parent, projectId: "other" }],
        new Set(),
        "p",
      ),
    ).toThrow("not found");
    expect(() =>
      validateBulkParents(["t"], [parent], new Set(["t"]), "p"),
    ).toThrow("cannot be a parent");
  });
});

describe("bulk label name conflicts", () => {
  it("rejects duplicate names on one task but permits them on different tasks", () => {
    const labels = new Map([
      [
        "a",
        {
          id: "a",
          name: "same",
          color: "red",
          workspaceId: "w",
          projectId: null,
          taskId: null,
          deletionStartedAt: null,
        },
      ],
      [
        "b",
        {
          id: "b",
          name: "same",
          color: "blue",
          workspaceId: "w",
          projectId: null,
          taskId: null,
          deletionStartedAt: null,
        },
      ],
    ]);
    const first = { ...task("first"), labelIds: ["a", "b"] };
    expect(() => validateBulkLabelNames([first], labels)).toThrow(
      "Duplicate label name",
    );
    expect(() =>
      validateBulkLabelNames(
        [
          { ...first, labelIds: ["a"] },
          { ...task("second"), labelIds: ["b"] },
        ],
        labels,
      ),
    ).not.toThrow();
  });
});
