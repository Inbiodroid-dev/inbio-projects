import { describe, expect, it } from "vite-plus/test";
import { makeDraft } from "./create-task-batch";
import { withDefaultRepository } from "./default-repository";

describe("withDefaultRepository", () => {
  it("fills only an untouched draft", () => {
    const draft = makeDraft([]);
    expect(withDefaultRepository(draft, "a").integrationId).toBe("a");
    expect(
      withDefaultRepository({ ...draft, integrationId: null }, "a")
        .integrationId,
    ).toBeNull();
  });
});
