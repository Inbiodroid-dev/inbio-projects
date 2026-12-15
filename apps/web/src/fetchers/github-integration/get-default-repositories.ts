import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

/** The repository a new task and a new subtask start in, as the API decides. */
async function getDefaultRepositories(projectId: string) {
  const response = await client["github-integration"].project[":projectId"][
    "default-repository"
  ].$get({ param: { projectId } });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default getDefaultRepositories;
