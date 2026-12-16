import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import useGetCachedCustomFieldValues from "./use-get-all-custom-field-values-by-project";

const fetchValues = vi.hoisted(() => vi.fn());
vi.mock("@/fetchers/custom-field/get-custom-field-values-by-project", () => ({
  default: fetchValues,
}));

describe("project custom field values", () => {
  it("loads once per project and indexes values for all tasks", async () => {
    fetchValues.mockResolvedValueOnce([
      { taskId: "a", fieldId: "field", value: "one" },
      { taskId: "b", fieldId: "field", value: "two" },
    ]);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => useGetCachedCustomFieldValues("project", true),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.getValuesForTask("a")).toHaveLength(1),
    );
    expect(result.current.getValuesForTask("b")[0]?.value).toBe("two");
    expect(result.current.getValuesForTask("missing")).toEqual([]);
    expect(fetchValues).toHaveBeenCalledTimes(1);
  });
});
