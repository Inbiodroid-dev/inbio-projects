import { PROJECT_ACCESS_MODES } from "../project-access/project-access-mode";
import { z } from "../openapi";

export const workspaceIdParam = z.object({ workspaceId: z.string() });

export const workspaceMemberParam = z.object({
  workspaceId: z.string(),
  userId: z.string(),
});

export const workspaceMembersQuery = z.object({
  projectId: z.string().optional().openapi({
    description:
      "Only return members who can access this project, for example to fill an assignee picker.",
  }),
});

export const updateMemberProjectAccessBody = z.object({
  projectAccess: z.enum(PROJECT_ACCESS_MODES).openapi({
    description:
      '"all" gives access to every project in the workspace, including future ones. "selected" limits the member to projectIds.',
  }),
  projectIds: z.array(z.string()).default([]).openapi({
    description:
      'Projects the member can access when projectAccess is "selected".',
  }),
});

export const workspaceCapabilitiesSchema = z
  .object({
    workspaceId: z.string(),
    role: z.string(),
    capabilities: z.object({
      manageProjects: z.boolean(),
      createProjects: z.boolean(),
      updateProjects: z.boolean(),
      shareProjects: z.boolean(),
      deleteProjects: z.boolean(),
      updateTasks: z.boolean(),
      createTasks: z.boolean(),
      deleteTasks: z.boolean(),
      assignTasks: z.boolean(),
      createLabels: z.boolean(),
      updateLabels: z.boolean(),
      deleteLabels: z.boolean(),
      manageWorkspace: z.boolean(),
      manageSettings: z.boolean(),
      deleteWorkspace: z.boolean(),
      inviteUsers: z.boolean(),
      manageTeam: z.boolean(),
      updateMembers: z.boolean(),
      removeMembers: z.boolean(),
    }),
  })
  .openapi("WorkspaceCapabilities");
