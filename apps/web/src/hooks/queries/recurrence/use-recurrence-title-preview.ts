import { keepPreviousData, useQuery } from "@tanstack/react-query";
import previewRecurrenceTitle from "@/fetchers/recurrence/preview-recurrence-title";

/** What a title template renders to for one occurrence, asked of the API that creates the real tasks. */
function useRecurrenceTitlePreview(input: {
  projectId: string;
  title: string;
  date: string;
  timeZone: string;
  count?: number;
}) {
  const ready = Boolean(
    input.projectId &&
    input.title.trim() &&
    !Number.isNaN(Date.parse(input.date)),
  );
  return useQuery({
    queryKey: ["recurrence-title-preview", input],
    queryFn: () => previewRecurrenceTitle(input),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

export default useRecurrenceTitlePreview;
