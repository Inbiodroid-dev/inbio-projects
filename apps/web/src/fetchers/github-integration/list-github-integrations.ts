import { client } from "@kaneo/libs";
import type { InferResponseType } from "hono";
import { HttpError } from "@/lib/http-error";

const route =
  client["github-integration"].project[":projectId"].integrations.$get;
export type GithubIntegration = InferResponseType<typeof route, 200>[number];

async function listGithubIntegrations(projectId: string) {
  const response = await client["github-integration"].project[
    ":projectId"
  ].integrations.$get({ param: { projectId } });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default listGithubIntegrations;
