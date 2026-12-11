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
  status: "planned",
  priority: "medium",
  userId: "user",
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
