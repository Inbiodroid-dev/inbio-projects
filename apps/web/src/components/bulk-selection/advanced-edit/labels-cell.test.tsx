import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import LabelsCell from "./labels-cell";
import type { Label } from "./model";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const labels = [
  { id: "1", name: "backend", color: "blue", taskId: null },
  { id: "2", name: "gestion", color: "green", taskId: null },
  { id: "3", name: "gestion", color: "green", taskId: null },
  { id: "4", name: "assigned", color: "red", taskId: "task" },
] as Label[];
afterEach(cleanup);
function setup(value: string[], disabled = false) {
  const onChange = vi.fn();
  render(
    <LabelsCell
      label="Labels 1"
      labels={labels}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />,
  );
  return onChange;
}
describe("labels cell", () => {
  it("shows the selected labels as chips and removes one", () => {
    const onChange = setup(["backend", "gestion"]);
    expect(screen.getByText("backend")).toBeInTheDocument();
    fireEvent.click(
      screen.getByLabelText("tasks:advancedEdit.labelsRemove backend"),
    );
    expect(onChange).toHaveBeenCalledWith(["gestion"]);
  });
  it("adds a label from the searchable list, once per name", async () => {
    const onChange = setup(["backend"]);
    fireEvent.click(screen.getByLabelText("Labels 1"));
    expect(await screen.findAllByRole("checkbox")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("tasks:advancedEdit.labelsSearch"), {
      target: { value: "ges" },
    });
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(1);
    fireEvent.click(boxes[0]);
    expect(onChange).toHaveBeenCalledWith(["backend", "gestion"]);
  });
  it("cannot be changed when disabled", () => {
    setup(["backend"], true);
    expect(screen.getByLabelText("Labels 1")).toBeDisabled();
    expect(
      screen.getByLabelText("tasks:advancedEdit.labelsRemove backend"),
    ).toBeDisabled();
  });
});
