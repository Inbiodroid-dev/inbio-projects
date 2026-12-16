import { describe, expect, it } from "vite-plus/test";
import type {
  taskTable,
  labelTable,
  customFieldDefinitionTable,
  customFieldValueTable,
} from "../../database/schema";
import { bulkPatchTasksBody } from "../schema";
import { planBulkPatch } from "./plan-bulk-patch";

const date = new Date("2026-01-01");
const task: typeof taskTable.$inferSelect = {
  id: "t",
  projectId: "p",
  position: 1,
  number: 1,
  userId: "u",
  title: "old",
  description: "description",
  status: "to-do",
  columnId: "todo",
  priority: "low",
  startDate: date,
  dueDate: new Date("2026-01-10"),
  isParentTask: false,
  integrationId: null,
  recurrenceId: null,
  recurrenceOccurrence: null,
  pendingSetup: [],
  createdAt: date,
  updatedAt: date,
};
const label: typeof labelTable.$inferSelect = {
  id: "l",
  name: "label",
  color: "red",
  workspaceId: "w",
  projectId: null,
  taskId: null,
  deletionStartedAt: null,
  createdAt: date,
  updatedAt: date,
};
const field: typeof customFieldDefinitionTable.$inferSelect = {
  id: "f",
  projectId: "p",
  name: "Field",
  type: "number",
  required: false,
  defaultValue: null,
  options: null,
  position: 0,
  createdAt: date,
  updatedAt: date,
};
const value: typeof customFieldValueTable.$inferSelect = {
  id: "v",
  taskId: "t",
  fieldId: "f",
  value: "2",
  createdAt: date,
  updatedAt: date,
};
function plan(
  changes: unknown,
  options: {
    assignments?: (typeof labelTable.$inferSelect)[];
    label?: typeof labelTable.$inferSelect;
    repositories?: string[];
    current?: typeof taskTable.$inferSelect;
  } = {},
) {
  const input = bulkPatchTasksBody.parse({ tasks: [{ taskId: "t", changes }] });
  return planBulkPatch(
    input.tasks,
    [options.current ?? task],
    [options.label ?? label],
    options.assignments ?? [],
    [field],
    [value],
    new Map([
      ["to-do", "todo"],
      ["done", "done"],
    ]),
    "w",
    new Set(options.repositories),
  )[0]!;
}
describe("bulk patch repository", () => {
  it("moves a task to a connected repository", () => {
    const result = plan({ integrationId: "repo" }, { repositories: ["repo"] });
    expect(result.after.integrationId).toBe("repo");
    expect(result.repositoryChanged).toBe(true);
    expect(result.scalarChanged).toBe(false);
    expect(result.changed).toBe(true);
  });
  it("takes a task out of GitHub with null", () => {
    const result = plan(
      { integrationId: null },
      { current: { ...task, integrationId: "repo" } },
    );
    expect(result.after.integrationId).toBeNull();
    expect(result.repositoryChanged).toBe(true);
  });
  it("rejects a repository that is not connected to the project", () => {
    expect(() =>
      plan({ integrationId: "other" }, { repositories: ["repo"] }),
    ).toThrow("connected to this project");
  });
  it("treats the repository the task already has as a no-op", () => {
    const result = plan(
      { integrationId: "repo" },
      { current: { ...task, integrationId: "repo" } },
    );
    expect(result.repositoryChanged).toBe(false);
    expect(result.changed).toBe(false);
  });
  it("preserves the repository when it is omitted", () => {
    const result = plan(
      { title: "new" },
      { current: { ...task, integrationId: "repo" } },
    );
    expect(result.after.integrationId).toBe("repo");
    expect(result.repositoryChanged).toBe(false);
  });
});
describe("bulk patch planning", () => {
  it("merges nullable and omitted values and detects effective changes", () => {
    const result = plan({
      userId: "other",
      dueDate: null,
      status: "done",
      labels: { add: ["l"] },
      customFields: [{ fieldId: "f", value: " 3 " }],
    });
    expect(result.after).toMatchObject({
      title: "old",
      description: "description",
      userId: "other",
      dueDate: null,
      startDate: date,
      status: "done",
      columnId: "done",
    });
    expect(result.added).toEqual([label]);
    expect(result.fieldChanges).toEqual([{ fieldId: "f", value: "3" }]);
    expect(result.changed).toBe(true);
  });
  it("identifies no-ops across scalar, label and field changes", () => {
    const assigned = { ...label, id: "assignment", taskId: "t" };
    expect(
      plan(
        {
          priority: "low",
          labels: { add: ["l"] },
          customFields: [{ fieldId: "f", value: "2" }],
        },
        { assignments: [assigned] },
      ).changed,
    ).toBe(false);
    expect(plan({ labels: { remove: ["l"] } }).changed).toBe(false);
  });
  it("only attaches project labels to tasks of their own project", () => {
    const own = { ...label, projectId: "p" };
    const foreign = { ...label, projectId: "other" };
    expect(plan({ labels: { add: ["l"] } }, { label: own }).added).toEqual([
      own,
    ]);
    expect(() => plan({ labels: { add: ["l"] } }, { label: foreign })).toThrow(
      "belongs to another project",
    );
  });
  it("rejects invalid references, values and final dates before persistence", () => {
    expect(() => plan({ status: "missing" })).toThrow();
    expect(() => plan({ labels: { add: ["missing"] } })).toThrow();
    expect(() =>
      plan({ customFields: [{ fieldId: "f", value: "NaN" }] }),
    ).toThrow();
    expect(() => plan({ startDate: "2026-02-01" })).toThrow();
    expect(() =>
      planBulkPatch(
        [{ taskId: "missing", changes: { title: "x" } }],
        [task],
        [],
        [],
        [],
        [],
        new Map(),
        "w",
      ),
    ).toThrow();
  });
});
