import { describe, expect, it } from "vite-plus/test";
import {
  batchTask,
  batchSubtask,
  canAddDraft,
  canDuplicateDraft,
  draftIsValid,
  duplicateDraft,
  makeDraft,
} from "./create-task-batch";

describe("task drafts", () => {
  it("preserves every custom-field default including false and multiple selections in bulk payloads", () => {
    const fields = [
      { id: "text", type: "text", defaultValue: "Pendiente" },
      { id: "number", type: "number", defaultValue: "0" },
      { id: "date", type: "date", defaultValue: "2026-03-01" },
      { id: "dropdown", type: "dropdown", defaultValue: "Marzo" },
      { id: "multi", type: "multiselect", defaultValue: '["Marzo","Abril"]' },
      { id: "boolean", type: "boolean", defaultValue: "false" },
    ].map((field) => ({
      ...field,
      type: field.type as
        | "text"
        | "number"
        | "date"
        | "dropdown"
        | "multiselect"
        | "boolean",
      projectId: "p1",
      name: field.id,
      required: false,
      options: null,
      position: 0,
      createdAt: "",
      updatedAt: "",
    }));
    const draft = makeDraft(fields);
    expect(batchTask(draft, "todo").customFields).toEqual(
      fields.map((field) => ({ fieldId: field.id, value: field.defaultValue })),
    );
    draft.customFields.number = "7";
    expect(batchSubtask(draft, "todo").customFields).toContainEqual({
      fieldId: "number",
      value: "7",
    });
  });

  it("limits a batch to 500 tasks", () => {
    expect(canAddDraft(499)).toBe(true);
    expect(canAddDraft(500)).toBe(false);
  });
  it("retains attachments only on the original and rejects duplicating referenced drafts", () => {
    const original = {
      ...makeDraft([]),
      title: "Original",
      userId: "alice",
      description: "![image](/asset/draft-id)",
      draftAssetIds: ["draft-id"],
    };
    expect(canDuplicateDraft(original)).toBe(false);
    expect(duplicateDraft(original)).toBeNull();
    expect(batchTask(original, "todo").draftAssetIds).toEqual(["draft-id"]);
    const unrelated = { ...original, description: "Text" };
    const copy = duplicateDraft(unrelated);
    expect(copy?.draftAssetIds).toEqual([]);
    expect(copy?.clientId).not.toBe(original.clientId);
    expect(original.draftAssetIds).toEqual(["draft-id"]);
  });
  it("omits assignment and hierarchy from the bulk subtask payload", () => {
    const draft = {
      ...makeDraft([]),
      title: "Child",
      userId: "parent-owner",
      collaboratorIds: ["parent-owner", "helper"],
    };
    const payload = batchSubtask(draft, "to-do");
    expect(payload).not.toHaveProperty("userId");
    expect(payload).not.toHaveProperty("parent");
    expect(payload).not.toHaveProperty("parentTaskId");
    expect(payload).not.toHaveProperty("isParentTask");
    expect(payload.collaboratorIds).toEqual(["helper"]);
  });
  it("requires a project assignee and preserves collaborators", () => {
    const draft = {
      ...makeDraft([]),
      title: "Task",
      userId: "alice",
      collaboratorIds: ["alice", "bob"],
    };
    expect(draftIsValid(draft, [], [])).toBe(false);
    expect(draftIsValid(draft, [{ id: "alice" }], [])).toBe(true);
    expect(batchTask(draft, "todo").collaboratorIds).toEqual(["bob"]);
    expect(batchTask(draft, "todo")).not.toHaveProperty("isParentTask");
    expect(batchTask(draft, "todo", true).isParentTask).toBe(true);
  });
});
