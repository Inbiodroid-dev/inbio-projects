import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function previewRecurrenceTitle(query: {
  projectId: string;
  title: string;
  date: string;
  timeZone: string;
  count?: number;
}) {
  const { projectId, count, ...rest } = query;
  const response = await client.recurrence.project[":projectId"][
    "title-preview"
  ].$get({
    param: { projectId },
    query: { ...rest, count: String(count ?? 1) },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default previewRecurrenceTitle;
