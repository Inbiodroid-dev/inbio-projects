import { format } from "date-fns";
import type { CreateRecurrenceRequest } from "@/fetchers/recurrence/create-recurrence";
import type getRecurrencesByProject from "@/fetchers/recurrence/get-recurrences-by-project";
import type { UpdateRecurrenceRequest } from "@/fetchers/recurrence/update-recurrence";
import {
  fieldsToPreset,
  presetToFields,
  type SchedulePreset,
  sameSchedule,
} from "./schedule-presets";

export type Recurrence = Awaited<
  ReturnType<typeof getRecurrencesByProject>
>[number];

export type RequiredField = Recurrence["template"]["required"][number];

/** What each occurrence creates: a parent task, a subtask of a chosen parent, or a parent with its own subtasks. */
export type RecurrenceKind = "parent" | "subtask" | "parentWithSubtasks";

export function kindOf(template: Recurrence["template"]): RecurrenceKind {
  if (template.parentTaskId) return "subtask";
  return template.subtasks.length > 0 ? "parentWithSubtasks" : "parent";
}

export type RecurrenceFormState = {
  kind: RecurrenceKind;
  /** The parent every occurrence hangs from, for the subtask kind. */
  parentTaskId: string | null;
  /** One title per line: the subtasks created under each parent occurrence. */
  subtaskTitles: string;
  preset: SchedulePreset;
  interval: number;
  title: string;
  description: string;
  priority: string;
  status: string;
  userId: string;
  collaboratorIds: string[];
  labelIds: string[];
  integrationId: string | null;
  required: RequiredField[];
  /** `yyyy-MM-ddTHH:mm`, as a datetime-local input holds it. */
  start: string;
  due: string;
  /** `yyyy-MM-dd`, or empty for never. */
  endsOn: string;
};

const LOCAL_INPUT = "yyyy-MM-dd'T'HH:mm";

export function toLocalInput(date: Date) {
  return format(date, LOCAL_INPUT);
}

export function emptyFormState(defaults: {
  status: string;
  userId: string;
  now?: Date;
}): RecurrenceFormState {
  const start = new Date(defaults.now ?? Date.now());
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const due = new Date(start.getTime() + 24 * 3_600_000);
  return {
    kind: "parent",
    parentTaskId: null,
    subtaskTitles: "",
    preset: "monthStart",
    interval: 1,
    title: "",
    description: "",
    priority: "low",
    status: defaults.status,
    userId: defaults.userId,
    collaboratorIds: [],
    labelIds: [],
    integrationId: null,
    required: [],
    start: toLocalInput(start),
    due: toLocalInput(due),
    endsOn: "",
  };
}

export function stateFromRecurrence(
  recurrence: Recurrence,
): RecurrenceFormState {
  const start = new Date(recurrence.anchorAt);
  const due = new Date(start.getTime() + recurrence.durationMinutes * 60_000);
  const { template } = recurrence;
  return {
    kind: kindOf(template),
    parentTaskId: template.parentTaskId,
    subtaskTitles: template.subtasks.map((subtask) => subtask.title).join("\n"),
    preset: fieldsToPreset(recurrence) ?? "weekly",
    interval: recurrence.interval,
    title: template.title,
    description: template.description ?? "",
    priority: template.priority,
    status: template.status,
    userId: template.userId ?? "",
    collaboratorIds: template.collaboratorIds,
    labelIds: template.labelIds,
    integrationId: template.integrationId,
    required: template.required,
    start: toLocalInput(start),
    due: toLocalInput(due),
    endsOn: recurrence.endsAt
      ? format(new Date(recurrence.endsAt), "yyyy-MM-dd")
      : "",
  };
}

function templateOf(state: RecurrenceFormState) {
  const subtask = state.kind === "subtask";
  return {
    title: state.title.trim(),
    description: state.description.trim() || null,
    priority: state.priority as CreateRecurrenceRequest["template"]["priority"],
    status: state.status,
    // A subtask is assigned like its parent, so the template carries no assignee.
    userId: subtask ? null : state.userId,
    parentTaskId: subtask ? state.parentTaskId : null,
    collaboratorIds: state.collaboratorIds,
    labelIds: state.labelIds,
    integrationId: state.integrationId,
    subtasks:
      state.kind === "parentWithSubtasks"
        ? state.subtaskTitles
            .split("\n")
            .map((title) => title.trim())
            .filter(Boolean)
            .map((title) => ({ title }))
        : [],
    required: state.required,
  };
}

/** The end of the last day, so a recurrence that ends on a date still runs that day. */
function endsAtOf(endsOn: string) {
  return endsOn ? new Date(`${endsOn}T23:59:59`).toISOString() : null;
}

export function isValidWindow(
  state: Pick<RecurrenceFormState, "start" | "due">,
) {
  const start = Date.parse(state.start);
  const due = Date.parse(state.due);
  return Number.isFinite(start) && Number.isFinite(due) && due > start;
}

export function buildCreateBody(
  projectId: string,
  state: RecurrenceFormState,
  timeZone: string,
): CreateRecurrenceRequest {
  return {
    projectId,
    ...presetToFields(state.preset, state.interval),
    timeZone,
    startDate: new Date(state.start).toISOString(),
    dueDate: new Date(state.due).toISOString(),
    endsAt: endsAtOf(state.endsOn),
    template: { ...templateOf(state), customFields: [] },
    enabled: true,
  };
}

/**
 * Only what changed in the schedule is sent: the API treats any schedule field
 * as a new rule and looks forward from now, which would skip an occurrence that
 * was due but not generated yet.
 */
export function buildUpdateBody(
  recurrence: Recurrence,
  state: RecurrenceFormState,
): UpdateRecurrenceRequest {
  const initial = stateFromRecurrence(recurrence);
  const fields = presetToFields(state.preset, state.interval);
  const body: UpdateRecurrenceRequest = {
    template: templateOf(state),
    endsAt: endsAtOf(state.endsOn),
  };
  if (!sameSchedule(fields, recurrence)) Object.assign(body, fields);
  if (state.start !== initial.start || state.due !== initial.due) {
    body.startDate = new Date(state.start).toISOString();
    body.dueDate = new Date(state.due).toISOString();
  }
  return body;
}
