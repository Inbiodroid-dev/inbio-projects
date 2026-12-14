import { describe, expect, it } from "vite-plus/test";
import { makeDraft } from "./create-task-batch";
import { defaultRepository, withDefaultRepository } from "./default-repository";

const one = [{ id: "a" }];
const two = [{ id: "a" }, { id: "b" }];

describe("defaultRepository", () => {
  it("leaves a task without a repository", () => {
    expect(defaultRepository(one, false)).toBeNull();
    expect(defaultRepository(two, false)).toBeNull();
  });

  it("gives a subtask the repository only when there is one", () => {
    expect(defaultRepository(one, true)).toBe("a");
    expect(defaultRepository(two, true)).toBeNull();
    expect(defaultRepository([], true)).toBeNull();
  });

  it("does not decide for a subtask before the repositories load", () => {
    expect(defaultRepository(undefined, true)).toBeUndefined();
  });
});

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
