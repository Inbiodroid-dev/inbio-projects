import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function getLabelsByProject({ projectId }: { projectId: string }) {
  const response = await client.label.project[":projectId"].$get({
    param: { projectId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default getLabelsByProject;
