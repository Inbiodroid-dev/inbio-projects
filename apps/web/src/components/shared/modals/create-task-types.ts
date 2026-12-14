import type { TaskDraft } from "./create-task-batch";

export type Priority = "no-priority" | "low" | "medium" | "high" | "urgent";

export type LabelColor =
  | "gray"
  | "dark-gray"
  | "purple"
  | "teal"
  | "green"
  | "yellow"
  | "orange"
  | "pink"
  | "red";

export type Label = {
  id: string;
  name: string;
  color: string;
  taskId: string | null;
  workspaceId: string;
  projectId: string | null;
  createdAt: string;
};

export type PopoverStep = "select" | "color";

type CustomFieldType =
  | "text"
  | "number"
  | "date"
  | "dropdown"
  | "boolean"
  | "multiselect";

export type CustomFieldDefinition = {
  id: string;
  projectId: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  defaultValue: string | null;
  options: string[] | null;
  position: number;
  createdAt: string;
  updatedAt: string;
};

// A task that was just created, with what its subtasks inherit from it.
export type CreatedTask = {
  id: string;
  projectId: string;
  number: number | null;
  title: string;
  assigneeId: string | null;
  collaborators: { id: string; name: string; image: string | null }[];
};

// Lets a caller hold the drafts and create them later, in one go.
export type DeferredSubmit = {
  initialDrafts?: TaskDraft[];
  onDraftsChange: (drafts: TaskDraft[]) => void;
  submitLabel: string;
  canSubmit: boolean;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
};
