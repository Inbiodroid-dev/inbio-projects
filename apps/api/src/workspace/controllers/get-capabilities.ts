import { HTTPException } from "hono/http-exception";
import {
  getWorkspaceCapabilities,
  getWorkspaceMemberRole,
} from "../../utils/workspace-capabilities";

async function getCapabilitiesPerMember({
  workspaceId,
  userId,
}: {
  workspaceId: string;
  userId: string;
}) {
  const role = await getWorkspaceMemberRole(workspaceId, userId);
  if (!role) {
    throw new HTTPException(404, { message: "Workspace member not found" });
  }

  return {
    workspaceId,
    role,
    capabilities: await getWorkspaceCapabilities(workspaceId, role),
  };
}

export default getCapabilitiesPerMember;
