import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function getOwnershipGaps(workspaceId: string) {
  const response = await client.project["ownership-gaps"].$get({
    query: { workspaceId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default getOwnershipGaps;
