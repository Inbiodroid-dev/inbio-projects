import { describe, expect, it } from "vite-plus/test";
import {
  buildCreateBody,
  buildUpdateBody,
  emptyFormState,
  isValidWindow,
  type Recurrence,
  stateFromRecurrence,
} from "./form-state";

const recurrence = {
  id: "r1",
  projectId: "p1",
  createdBy: "u1",
  frequency: "monthly",
  interval: 1,
  weekdays: [],
  monthDay: 1,
  timeZone: "UTC",
  startTime: "09:00",
  anchorAt: "2026-01-01T09:00:00.000Z",
  durationMinutes: 1440,
  template: {
    title: "Inventory {YYYY}-{MM}",
    description: null,
    priority: "low",
    status: "to-do",
    userId: "u1",
    collaboratorIds: [],
    labelIds: [],
    customFields: [],
    integrationId: null,
    subtasks: [],
    required: ["collaborators"],
  },
  nextRunAt: "2026-02-01T09:00:00.000Z",
  lastRunAt: null,
  endsAt: null,
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
} as unknown as Recurrence;

describe("recurrence form state", () => {
  it("starts an hour from now and lasts a day", () => {
    const state = emptyFormState({
      status: "to-do",
      userId: "u1",
      now: new Date(2026, 0, 5, 10, 20),
    });
    expect(state.start).toBe("2026-01-05T11:00");
    expect(state.due).toBe("2026-01-06T11:00");
    expect(isValidWindow(state)).toBe(true);
  });

  it("rejects an end that is not after the start", () => {
    expect(
      isValidWindow({ start: "2026-01-05T11:00", due: "2026-01-05T11:00" }),
    ).toBe(false);
    expect(isValidWindow({ start: "2026-01-05T11:00", due: "" })).toBe(false);
  });

  it("builds a create request from a shortcut", () => {
    const state = {
      ...emptyFormState({ status: "to-do", userId: "u1" }),
      title: " Inventory ",
      preset: "monthEnd" as const,
    };
    const body = buildCreateBody("p1", state, "America/Mexico_City");
    expect(body).toMatchObject({
      projectId: "p1",
      frequency: "monthly",
      monthDay: -1,
      timeZone: "America/Mexico_City",
      endsAt: null,
      template: { title: "Inventory", description: null },
    });
  });

  it("creates a subtask recurrence with no assignee and a fixed parent", () => {
    const state = {
      ...emptyFormState({ status: "to-do", userId: "u1" }),
      title: "Count",
      kind: "subtask" as const,
      parentTaskId: "parent-1",
      subtaskTitles: "ignored",
    };
    const { template } = buildCreateBody("p1", state, "UTC");
    expect(template).toMatchObject({
      userId: null,
      parentTaskId: "parent-1",
      subtasks: [],
    });
  });

  it("creates a parent with one subtask per non-empty line", () => {
    const state = {
      ...emptyFormState({ status: "to-do", userId: "u1" }),
      title: "Inventory",
      kind: "parentWithSubtasks" as const,
      subtaskTitles: "Count shelves\n\n  Compare  \n",
    };
    const { template } = buildCreateBody("p1", state, "UTC");
    expect(template).toMatchObject({
      userId: "u1",
      parentTaskId: null,
      subtasks: [{ title: "Count shelves" }, { title: "Compare" }],
    });
  });

  it("reads the kind back from a stored template", () => {
    const withParent = {
      ...recurrence,
      template: { ...recurrence.template, parentTaskId: "x", userId: null },
    } as unknown as Recurrence;
    expect(stateFromRecurrence(withParent)).toMatchObject({
      kind: "subtask",
      parentTaskId: "x",
    });
    expect(stateFromRecurrence(recurrence).kind).toBe("parent");
  });

  it("sends only the template when the schedule did not change", () => {
    const state = { ...stateFromRecurrence(recurrence), title: "New title" };
    const body = buildUpdateBody(recurrence, state);
    expect(body.template?.title).toBe("New title");
    for (const key of [
      "frequency",
      "interval",
      "weekdays",
      "monthDay",
      "startDate",
      "dueDate",
    ])
      expect(body).not.toHaveProperty(key);
  });

  it("sends the new rule when the shortcut changes", () => {
    const state = {
      ...stateFromRecurrence(recurrence),
      preset: "monthEnd" as const,
    };
    expect(buildUpdateBody(recurrence, state)).toMatchObject({
      frequency: "monthly",
      monthDay: -1,
    });
  });

  it("sends both dates together when either moves", () => {
    const initial = stateFromRecurrence(recurrence);
    const body = buildUpdateBody(recurrence, {
      ...initial,
      due: "2099-01-01T09:00",
    });
    expect(body.startDate).toBeDefined();
    expect(body.dueDate).toBeDefined();
  });

  it("round-trips a stored recurrence into the form", () => {
    const state = stateFromRecurrence(recurrence);
    expect(state).toMatchObject({
      preset: "monthStart",
      title: "Inventory {YYYY}-{MM}",
      required: ["collaborators"],
    });
    expect(isValidWindow(state)).toBe(true);
  });
});
