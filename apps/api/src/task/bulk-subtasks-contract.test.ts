import { describe, expect, it } from "vite-plus/test";
import { bulkCreateSubtasksBody } from "./schema";

const item = {
  clientId: "one",
  title: "Subtask",
  description: "",
  priority: "medium",
  status: "to-do",
};

describe("bulk subtask request", () => {
  it.each(["parent", "parentTaskId", "userId", "isParentTask"])(
    "rejects the forbidden field %s",
    (field) => {
      expect(
        bulkCreateSubtasksBody.safeParse({
          tasks: [{ ...item, [field]: "value" }],
        }).success,
      ).toBe(false);
    },
  );
  it("enforces the 1 to 500 item limit", () => {
    expect(bulkCreateSubtasksBody.safeParse({ tasks: [] }).success).toBe(false);
    expect(
      bulkCreateSubtasksBody.safeParse({
        tasks: Array.from({ length: 500 }, () => item),
      }).success,
    ).toBe(true);
    expect(
      bulkCreateSubtasksBody.safeParse({
        tasks: Array.from({ length: 501 }, () => item),
      }).success,
    ).toBe(false);
  });
  it("accepts collaborator, label and custom field inputs", () => {
    expect(
      bulkCreateSubtasksBody.parse({
        dryRun: true,
        tasks: [
          {
            ...item,
            collaboratorIds: ["user"],
            labelIds: ["label"],
            customFields: [{ fieldId: "field", value: "value" }],
          },
        ],
      }).dryRun,
    ).toBe(true);
  });
});
