import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function getLabelsByWorkspace({
  workspaceId,
  scope,
}: {
  workspaceId: string;
  scope?: "workspace" | "project";
}) {
  const response = await client.label.workspace[":workspaceId"].$get({
    param: { workspaceId },
    query: scope ? { scope } : {},
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default getLabelsByWorkspace;
