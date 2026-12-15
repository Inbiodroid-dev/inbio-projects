import { describe, expect, it } from "vite-plus/test";
import {
  changesFor,
  createDraft,
  fieldChanged,
  type Label,
  type Task,
} from "./model";

const task = {
  id: "one",
  projectId: "project",
  title: "Original",
  description: "Description",
  priority: "medium",
  integrationId: null,
  startDate: "2026-01-01T00:00:00.000Z",
  dueDate: null,
} as Task;
const labels = [{ id: "canonical", name: "Label", taskId: null }] as Label[];

describe("advanced bulk changes", () => {
  it("keeps unchanged fields omitted and distinguishes clear from omission", () => {
    const draft = createDraft(task, labels, [
      { fieldId: "custom", value: "before" },
    ]);
    expect(changesFor(draft, labels)).toEqual({});
    draft.values.title = "New";
    draft.values.startDate = "";
    draft.values.description = "";
    draft.values.customFields.custom = "";
    draft.values.labels = [];
    expect(fieldChanged(draft, "title")).toBe(true);
    expect(changesFor(draft, labels)).toEqual({
      title: "New",
      startDate: null,
      description: "",
      customFields: [{ fieldId: "custom", value: "" }],
      labels: { remove: ["canonical"] },
    });
  });
  it("sends the repository change, and null to leave GitHub", () => {
    const moved = createDraft({ ...task, integrationId: "repo-a" }, [], []);
    moved.values.integrationId = "repo-b";
    const removed = createDraft({ ...task, integrationId: "repo-a" }, [], []);
    removed.values.integrationId = "";
    const added = createDraft(task, [], []);
    added.values.integrationId = "repo-a";
    const same = createDraft({ ...task, integrationId: "repo-a" }, [], []);
    expect(fieldChanged(moved, "integrationId")).toBe(true);
    expect(
      [moved, removed, added, same].map((draft) => changesFor(draft, labels)),
    ).toEqual([
      { integrationId: "repo-b" },
      { integrationId: null },
      { integrationId: "repo-a" },
      {},
    ]);
  });
  it("sends independent changes for each task", () => {
    const first = createDraft(task, [], []);
    const second = createDraft({ ...task, id: "two" }, [], []);
    first.values.title = "One";
    second.values.title = "Two";
    expect([changesFor(first, labels), changesFor(second, labels)]).toEqual([
      { title: "One" },
      { title: "Two" },
    ]);
  });
});
