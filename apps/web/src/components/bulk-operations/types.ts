import type { BulkCreateTasksRequest } from "@/fetchers/task/bulk-create-tasks";

export type TaskInput = BulkCreateTasksRequest["body"]["tasks"][number];
export type Row = Omit<
  TaskInput,
  "parent" | "isParentTask" | "draftAssetIds" | "customFields"
> & {
  userId: string;
  startDate: string;
  dueDate: string;
  labelIds: string[];
  collaboratorIds: string[];
  customFields: Record<string, string>;
};
export type Field = {
  id: string;
  name: string;
  type: string;
  required: boolean;
  defaultValue: string | null;
  options: string[] | null;
};
export type Option = { id: string; name: string; image: string | null };
