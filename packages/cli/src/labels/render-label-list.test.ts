import { describe, expect, it } from "vite-plus/test";
import { makeUi } from "../render/ui.js";
import { type LabelListRow, renderLabelList } from "./render-label-list.js";

const ui = (columns = 80) =>
  makeUi({
    color: 0,
    unicode: true,
    hyperlinks: false,
    animate: false,
    columns,
  });

const rows: ReadonlyArray<LabelListRow> = [
  { id: "l1", name: "Bug", color: "red", deleting: false },
  { id: "l2", name: "Docs", color: "#00ff00", deleting: false },
  { id: "l3", name: "Old", color: "gray", deleting: true },
];

describe("renderLabelList", () => {
  it("shows a chip and the name, marking labels being deleted", () => {
    expect(renderLabelList(ui(), rows)).toEqual([
      "",
      "  ●  Bug",
      "  ●  Docs",
      "  ●  Old · deleting",
      "",
    ]);
  });

  it("colors the chip at truecolor", () => {
    const colored = makeUi({
      color: 3,
      unicode: true,
      hyperlinks: false,
      animate: false,
      columns: 80,
    });
    expect(renderLabelList(colored, rows)[1]).toContain(
      "\u001b[38;2;231;0;11m●\u001b[39m",
    );
  });

  it("points to label create when there are none", () => {
    expect(renderLabelList(ui(), [])).toEqual([
      "",
      "  No labels in this workspace yet. Create one with kaneo label create <name>.",
      "",
    ]);
  });
});
