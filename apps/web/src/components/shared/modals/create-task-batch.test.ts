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
