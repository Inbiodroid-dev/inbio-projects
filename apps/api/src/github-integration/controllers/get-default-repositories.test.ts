import { describe, expect, it } from "vite-plus/test";
import { defaultRepositories } from "./get-default-repositories";

describe("defaultRepositories", () => {
  it("never preselects a repository for a task", () => {
    expect(defaultRepositories(["a"]).task).toBeNull();
    expect(defaultRepositories(["a", "b"]).task).toBeNull();
  });

  it("preselects the only repository for a subtask", () => {
    expect(defaultRepositories(["a"]).subtask).toBe("a");
  });

  it("leaves a subtask without repository when there are none or several", () => {
    expect(defaultRepositories([]).subtask).toBeNull();
    expect(defaultRepositories(["a", "b"]).subtask).toBeNull();
  });
});
