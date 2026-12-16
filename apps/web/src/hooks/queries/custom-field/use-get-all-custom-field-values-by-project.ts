import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import getCustomFieldValuesByProject from "@/fetchers/custom-field/get-custom-field-values-by-project";

export default function useGetCachedCustomFieldValues(
  projectId: string,
  enabled = false,
) {
  const { data } = useQuery({
    queryKey: ["custom-field-values", projectId],
    queryFn: () => getCustomFieldValuesByProject({ projectId }),
    enabled: Boolean(projectId) && enabled,
  });
  const values = useMemo(() => {
    const map = new Map<string, NonNullable<typeof data>>();
    for (const value of data ?? []) {
      const entries = map.get(value.taskId) ?? [];
      entries.push(value);
      map.set(value.taskId, entries);
    }
    return map;
  }, [data]);
  const getValuesForTask = useCallback(
    (taskId: string) => values.get(taskId) ?? [],
    [values],
  );
  return { getValuesForTask };
}
