import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";
import { type SyncParams, type SyncRules, syncQuery } from "./types";

export default async function previewSyncRules(
  { integrationId, ...param }: SyncParams,
  rules: SyncRules,
) {
  const response = await client["integration-sync"].project[":projectId"][
    ":provider"
  ].preview.$post({ param, query: syncQuery(integrationId), json: { rules } });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
