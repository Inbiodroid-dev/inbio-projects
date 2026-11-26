import { useMutation, useQueryClient } from "@tanstack/react-query";
import updateCustomField from "@/fetchers/custom-field/update-custom-field";
import { HttpError } from "@/lib/http-error";

function useUpdateCustomField(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateCustomField,
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ["custom-fields", projectId],
        (existing: Array<typeof updated> | undefined) =>
          existing?.map((field) => (field.id === updated.id ? updated : field)),
      );

      // Renaming an option rewrites the values tasks hold, so every view of
      // those values is stale, not just the definition.
      for (const queryKey of [
        ["custom-fields", projectId],
        ["custom-field-values"],
        ["custom-field-filter-values", projectId],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: (error) => {
      // A conflict means the cached definition is out of date.
      if (error instanceof HttpError && error.status === 409) {
        void queryClient.invalidateQueries({
          queryKey: ["custom-fields", projectId],
        });
      }
    },
  });
}

export default useUpdateCustomField;
