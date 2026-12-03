import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function moveProjectLabelToWorkspace({ id }: { id: string }) {
  const response = await client.label[":id"]["move-to-workspace"].$post({
    param: { id },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}

export default moveProjectLabelToWorkspace;
