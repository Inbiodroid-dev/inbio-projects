type TaskLabel = {
  id: string;
  name: string;
  color: string;
};

type TaskCollaborator = {
  id: string;
  name: string;
  image: string | null;
};

type TaskExternalLink = {
  id: string;
  taskId: string;
  integrationId: string | null;
  resourceType: string;
  externalId: string;
  url: string;
  title: string | null;
  metadata: Record<string, unknown> | null;
};

type TaskCustomFieldValue = {
  fieldId: string;
  value: string | null;
};

type ParentTask = {
  id: string;
  title: string;
  number: number | null;
  projectId: string;
};

type Task = {
  id: string;
  title: string;
  number: number | null;
  description: string | null;
  descriptionDeferred?: boolean;
  status: string;
  priority: string | null;
  startDate: string | null;
  dueDate: string | null;
  position: number | null;
  createdAt: string;
  updatedAt?: string;
  userId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeImage?: string | null;
  projectId: string;
  columnId?: string | null;
  subtaskCounts?: {
    completed: number;
    total: number;
    byStatus: Record<string, number>;
  };
  collaborators?: TaskCollaborator[];
  labels?: TaskLabel[];
  externalLinks?: TaskExternalLink[];
  customFieldValues?: TaskCustomFieldValue[];
  parentTask?: ParentTask | null;
  isParentTask?: boolean;
};

export default Task;
