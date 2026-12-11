import { describe, expect, it } from "vite-plus/test";
import { hasSelectedLabel } from "./label-filter";

const catalog = [
  { id: "def-robotica", name: "robotica" },
  { id: "def-diseno", name: "diseno" },
];

describe("hasSelectedLabel", () => {
  it("matches a task's copy of a selected catalog label by name", () => {
    const taskLabels = [{ id: "copy-1", name: "robotica" }];
    expect(hasSelectedLabel(taskLabels, ["def-robotica"], catalog)).toBe(true);
  });

  it("rejects a task without any selected label", () => {
    const taskLabels = [{ id: "copy-2", name: "diseno" }];
    expect(hasSelectedLabel(taskLabels, ["def-robotica"], catalog)).toBe(false);
  });

  it("still matches a selected id that is the task's own label", () => {
    const taskLabels = [{ id: "label-bug", name: "bug" }];
    expect(hasSelectedLabel(taskLabels, ["label-bug"], [])).toBe(true);
  });
});
