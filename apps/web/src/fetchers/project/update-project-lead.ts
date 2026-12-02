import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function updateProjectLead(projectId: string, leadId: string) {
  const response = await client.project[":id"].lead.$put({
    param: { id: projectId },
    json: { leadId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default updateProjectLead;
