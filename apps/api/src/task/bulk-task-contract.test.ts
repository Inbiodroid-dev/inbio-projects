import { describe, expect, it } from "vite-plus/test";

import {
  MAX_BULK_TASKS,
  bulkCreateTasksBody,
  bulkPatchTasksBody,
  bulkIdempotencyHeaders,
} from "./schema";

import { bulkCreateResponseSchema, bulkPatchResponseSchema } from "./response";

function makeTask(clientId: string) {
  return {
    clientId,
    title: `Task ${clientId}`,
    description: "",
    priority: "no-priority",
    status: "to-do",
  };
}

describe("Bulk create contract", () => {
  it("accepts a single task", () => {
    const result = bulkCreateTasksBody.safeParse({
      tasks: [makeTask("task-1")],
    });

    expect(result.success).toBe(true);
  });

  it("defaults dryRun to false", () => {
    const result = bulkCreateTasksBody.parse({
      tasks: [makeTask("task-1")],
    });

    expect(result.dryRun).toBe(false);
  });

  it("accepts the maximum batch size", () => {
    const tasks = Array.from({ length: MAX_BULK_TASKS }, (_, index) =>
      makeTask(`task-${index}`),
    );

    expect(bulkCreateTasksBody.safeParse({ tasks }).success).toBe(true);
  });

  it("rejects batches exceeding the maximum size", () => {
    const tasks = Array.from({ length: MAX_BULK_TASKS + 1 }, (_, index) =>
      makeTask(`task-${index}`),
    );

    expect(bulkCreateTasksBody.safeParse({ tasks }).success).toBe(false);
  });

  it("rejects empty batches", () => {
    expect(bulkCreateTasksBody.safeParse({ tasks: [] }).success).toBe(false);
  });

  it("rejects blank client IDs", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [makeTask("   ")],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate normalized label IDs", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [
          {
            ...makeTask("task-1"),
            labelIds: ["label-1", " label-1 "],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate normalized custom field IDs", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [
          {
            ...makeTask("task-1"),
            customFields: [
              { fieldId: "field-1", value: "a" },
              { fieldId: " field-1 ", value: "b" },
            ],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects blank persistent parent IDs", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [
          {
            ...makeTask("task-1"),
            parent: { taskId: "   " },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects unknown task properties", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [
          {
            ...makeTask("task-1"),
            unexpected: true,
          },
        ],
      }).success,
    ).toBe(false);
  });
});

function parsePatch(changes: Record<string, unknown>) {
  return bulkPatchTasksBody.safeParse({
    tasks: [{ taskId: "task-1", changes }],
  });
}

describe("Bulk patch contract", () => {
  it("accepts different changes for each task", () => {
    const result = bulkPatchTasksBody.safeParse({
      tasks: [
        {
          taskId: "task-1",
          changes: { priority: "high" },
        },
        {
          taskId: "task-2",
          changes: { dueDate: "2026-12-20" },
        },
      ],
    });

    expect(result.success).toBe(true);
  });

  // Parsing must retain omission so a future controller can preserve stored values.
  it("preserves omitted fields", () => {
    const result = bulkPatchTasksBody.parse({
      tasks: [
        {
          taskId: "task-1",
          changes: { priority: "high" },
        },
      ],
    });

    expect(result.tasks[0]?.changes).toEqual({
      priority: "high",
    });
  });

  it("accepts null for nullable fields", () => {
    expect(
      parsePatch({
        startDate: null,
        dueDate: null,
      }).success,
    ).toBe(true);
  });

  it("rejects null for non-nullable fields", () => {
    // A task always has an assignee, so it can be changed but never cleared.
    expect(parsePatch({ userId: null }).success).toBe(false);
    expect(parsePatch({ title: null }).success).toBe(false);
    expect(parsePatch({ status: null }).success).toBe(false);
    expect(parsePatch({ priority: null }).success).toBe(false);
  });

  it("rejects empty changes", () => {
    expect(parsePatch({}).success).toBe(false);
  });

  it("rejects empty label operations", () => {
    expect(parsePatch({ labels: {} }).success).toBe(false);
    expect(parsePatch({ labels: { add: [] } }).success).toBe(false);
  });

  it("rejects empty custom field operations", () => {
    expect(parsePatch({ customFields: [] }).success).toBe(false);
  });

  it("rejects contradictory label operations", () => {
    expect(
      parsePatch({
        labels: {
          add: ["label-1"],
          remove: ["label-1"],
        },
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate normalized label IDs", () => {
    expect(
      parsePatch({
        labels: {
          add: ["label-1", " label-1 "],
        },
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate normalized custom field IDs", () => {
    expect(
      parsePatch({
        customFields: [
          { fieldId: "field-1", value: "a" },
          { fieldId: " field-1 ", value: "b" },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate normalized task IDs", () => {
    const result = bulkPatchTasksBody.safeParse({
      tasks: [
        {
          taskId: "task-1",
          changes: { priority: "high" },
        },
        {
          taskId: " task-1 ",
          changes: { priority: "low" },
        },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects blank task IDs", () => {
    expect(
      bulkPatchTasksBody.safeParse({
        tasks: [
          {
            taskId: "   ",
            changes: { priority: "high" },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects unsupported changes", () => {
    expect(parsePatch({ projectId: "another-project" }).success).toBe(false);
  });

  it("rejects invalid priorities", () => {
    expect(parsePatch({ priority: "invalid" }).success).toBe(false);
  });

  it("rejects blank dates", () => {
    expect(parsePatch({ dueDate: "   " }).success).toBe(false);
  });
});

describe("Bulk response contracts", () => {
  it("accepts a successful creation response", () => {
    expect(
      bulkCreateResponseSchema.safeParse({
        success: true,
        dryRun: false,
        createdCount: 1,
        tasks: [
          {
            clientId: "task-1",
            taskId: "persisted-id",
            number: 42,
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("accepts a creation dry-run response", () => {
    expect(
      bulkCreateResponseSchema.safeParse({
        success: true,
        dryRun: true,
        validatedCount: 1,
        tasks: [
          {
            clientId: "task-1",
            valid: true,
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("rejects persistent identifiers in dry-run results", () => {
    expect(
      bulkCreateResponseSchema.safeParse({
        success: true,
        dryRun: true,
        validatedCount: 1,
        tasks: [
          {
            clientId: "task-1",
            valid: true,
            taskId: "persisted-id",
            number: 42,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects unknown root properties", () => {
    expect(
      bulkCreateResponseSchema.safeParse({
        success: true,
        dryRun: true,
        validatedCount: 1,
        unexpected: true,
        tasks: [{ clientId: "task-1", valid: true }],
      }).success,
    ).toBe(false);
  });

  it("rejects an invalid dry-run discriminator", () => {
    expect(
      bulkCreateResponseSchema.safeParse({
        success: true,
        dryRun: "true",
        validatedCount: 0,
        tasks: [],
      }).success,
    ).toBe(false);
  });

  it("accepts an executed patch response", () => {
    expect(
      bulkPatchResponseSchema.safeParse({
        success: true,
        dryRun: false,
        updatedCount: 1,
        tasks: [{ taskId: "task-1", changed: true }],
      }).success,
    ).toBe(true);
  });

  it("accepts a patch dry-run response", () => {
    expect(
      bulkPatchResponseSchema.safeParse({
        success: true,
        dryRun: true,
        updatedCount: 1,
        tasks: [
          { taskId: "task-1", changed: true },
          { taskId: "task-2", changed: false },
        ],
      }).success,
    ).toBe(true);
  });
});

describe("Bulk idempotency header contract", () => {
  it("accepts an omitted key at schema level", () => {
    expect(bulkIdempotencyHeaders.safeParse({}).success).toBe(true);
  });

  it("normalizes surrounding whitespace", () => {
    const result = bulkIdempotencyHeaders.parse({
      "idempotency-key": "  request-123  ",
    });

    expect(result["idempotency-key"]).toBe("request-123");
  });

  it("rejects empty keys", () => {
    expect(
      bulkIdempotencyHeaders.safeParse({
        "idempotency-key": "",
      }).success,
    ).toBe(false);
  });

  it("rejects whitespace-only keys", () => {
    expect(
      bulkIdempotencyHeaders.safeParse({
        "idempotency-key": "   ",
      }).success,
    ).toBe(false);
  });

  it("accepts a 128-character key", () => {
    expect(
      bulkIdempotencyHeaders.safeParse({
        "idempotency-key": "a".repeat(128),
      }).success,
    ).toBe(true);
  });

  it("rejects keys exceeding 128 characters", () => {
    expect(
      bulkIdempotencyHeaders.safeParse({
        "idempotency-key": "a".repeat(129),
      }).success,
    ).toBe(false);
  });
});

describe("Additional bulk contract invariants", () => {
  it.each([
    [0, false],
    [1, true],
    [MAX_BULK_TASKS, true],
    [MAX_BULK_TASKS + 1, false],
  ])("validates a patch batch of %i tasks", (count, valid) => {
    const tasks = Array.from({ length: count }, (_, i) => ({
      taskId: `t${i}`,
      changes: { title: "x" },
    }));
    const result = bulkPatchTasksBody.safeParse({ tasks });
    expect(result.success).toBe(valid);
    if (!result.success)
      expect(result.error.issues[0]?.path).toEqual(["tasks"]);
  });

  it.each([
    "title",
    "description",
    "status",
    "priority",
    "customFields",
    "labels",
  ])("rejects null for %s", (field) => {
    const result = parsePatch({ [field]: null });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues[0]?.path).toEqual([
        "tasks",
        0,
        "changes",
        field,
      ]);
  });

  it("normalizes creation assignee and staged asset IDs", () => {
    const result = bulkCreateTasksBody.parse({
      tasks: [
        { ...makeTask("x"), userId: " user ", draftAssetIds: [" asset "] },
      ],
    });
    expect(result.tasks[0]).toMatchObject({
      userId: "user",
      draftAssetIds: ["asset"],
    });
  });

  it.each([
    [{ userId: "  " }, ["tasks", 0, "userId"], "Too small"],
    [{ draftAssetIds: [" "] }, ["tasks", 0, "draftAssetIds", 0], "Too small"],
    [
      { draftAssetIds: ["x", " x "] },
      ["tasks", 0, "draftAssetIds"],
      "Duplicate draft asset IDs are not allowed",
    ],
    [
      { draftAssetIds: Array.from({ length: 101 }, (_, i) => `${i}`) },
      ["tasks", 0, "draftAssetIds"],
      "Too big",
    ],
  ])("rejects invalid creation IDs %#", (extra, path, message) => {
    const result = bulkCreateTasksBody.safeParse({
      tasks: [{ ...makeTask("x"), ...extra }],
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path,
            message: expect.stringContaining(message),
          }),
        ]),
      );
  });

  it("accepts 100 staged asset IDs", () => {
    expect(
      bulkCreateTasksBody.safeParse({
        tasks: [
          {
            ...makeTask("x"),
            draftAssetIds: Array.from({ length: 100 }, (_, i) => `${i}`),
          },
        ],
      }).success,
    ).toBe(true);
  });

  it.each([
    [
      {
        success: true,
        dryRun: false,
        createdCount: 2,
        tasks: [{ clientId: "c", taskId: "t", number: 1 }],
      },
      "createdCount",
      "Created count",
    ],
    [
      {
        success: true,
        dryRun: true,
        validatedCount: 2,
        tasks: [{ clientId: "c", valid: true }],
      },
      "validatedCount",
      "Validated count",
    ],
  ])("rejects inconsistent creation counts %#", (body, path, message) => {
    const result = bulkCreateResponseSchema.safeParse(body);
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: [path],
            message: expect.stringContaining(message),
          }),
        ]),
      );
  });

  it.each([true, false])(
    "rejects inconsistent patch counts with dryRun=%s",
    (dryRun) => {
      const result = bulkPatchResponseSchema.safeParse({
        success: true,
        dryRun,
        updatedCount: 2,
        tasks: [
          { taskId: "t", changed: true },
          { taskId: "u", changed: false },
        ],
      });
      expect(result.success).toBe(false);
      if (!result.success)
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ["updatedCount"],
              message: expect.stringContaining("Updated count"),
            }),
          ]),
        );
    },
  );

  it.each(["", "   "])("rejects blank response identifiers %#", (id) => {
    for (const body of [
      {
        success: true,
        dryRun: false,
        createdCount: 1,
        tasks: [{ clientId: id, taskId: "t", number: 1 }],
      },
      {
        success: true,
        dryRun: false,
        createdCount: 1,
        tasks: [{ clientId: "c", taskId: id, number: 1 }],
      },
      {
        success: true,
        dryRun: true,
        validatedCount: 1,
        tasks: [{ clientId: id, valid: true }],
      },
    ])
      expect(bulkCreateResponseSchema.safeParse(body).success).toBe(false);
    expect(
      bulkPatchResponseSchema.safeParse({
        success: true,
        dryRun: false,
        updatedCount: 0,
        tasks: [{ taskId: id, changed: false }],
      }).success,
    ).toBe(false);
  });

  it("normalizes response IDs", () => {
    const result = bulkCreateResponseSchema.parse({
      success: true,
      dryRun: false,
      createdCount: 1,
      tasks: [{ clientId: " c ", taskId: " t ", number: 1 }],
    });
    expect(result.tasks[0]).toMatchObject({ clientId: "c", taskId: "t" });
  });

  it.each([
    { tasks: [makeTask("x")], extra: true },
    { tasks: [{ ...makeTask("x"), parent: { clientId: "a", taskId: "b" } }] },
    {
      tasks: [
        {
          ...makeTask("x"),
          customFields: [{ fieldId: "f", value: "v", extra: true }],
        },
      ],
    },
  ])("rejects unknown or contradictory creation properties %#", (body) => {
    expect(bulkCreateTasksBody.safeParse(body).success).toBe(false);
  });

  it.each([
    { tasks: [{ taskId: "t", changes: { title: "x" }, extra: true }] },
    {
      tasks: [
        { taskId: "t", changes: { labels: { add: ["x"], extra: true } } },
      ],
    },
    {
      tasks: [
        {
          taskId: "t",
          changes: {
            customFields: [{ fieldId: "f", value: "v", extra: true }],
          },
        },
      ],
    },
    { tasks: [{ taskId: "t", changes: { title: "x" } }], extra: true },
  ])("rejects unknown patch properties %#", (body) => {
    expect(bulkPatchTasksBody.safeParse(body).success).toBe(false);
  });

  it("reports contradictory labels at the label path", () => {
    const result = parsePatch({ labels: { add: [" x "], remove: ["x"] } });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["tasks", 0, "changes", "labels"],
            message: "A label cannot be added and removed simultaneously",
          }),
        ]),
      );
  });
});
