import { client } from "@kaneo/libs";

export type WorkspaceCapabilities = Awaited<
  ReturnType<typeof getWorkspaceCapabilities>
>;

export async function getWorkspaceCapabilities(workspaceId: string) {
  const response = await client.workspace[
    ":workspaceId"
  ].member.capabilities.me.$get({
    param: { workspaceId },
  });
  if (!response.ok) throw new Error("Failed to get workspace capabilities");
  return response.json();
}

export default getWorkspaceCapabilities;
