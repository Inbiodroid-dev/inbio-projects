import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import SelectionHint from "./selection-hint";
import SelectionControls from "./selection-controls";
import boardSelection from "@/store/bulk-selection";
import backlogSelection from "@/store/backlog-bulk-selection";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { modifier: string }) =>
      key === "tasks:bulk.selectionHint" ? `${options?.modifier} + click` : key,
  }),
}));
beforeEach(() => {
  boardSelection.setState(boardSelection.getInitialState());
  backlogSelection.setState(backlogSelection.getInitialState());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("selection controls", () => {
  it.each([
    ["MacIntel", "⌘"],
    ["Win32", "Ctrl"],
  ])(
    "shows the %s keyboard modifier without a range hint",
    (platform, modifier) => {
      vi.stubGlobal("navigator", { platform });
      render(<SelectionHint />);
      expect(
        screen.getByText(new RegExp(`${modifier} \\+ click`)),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("tasks:bulk.rangeHint"),
      ).not.toBeInTheDocument();
    },
  );
  it.each([
    ["board", boardSelection],
    ["backlog", backlogSelection],
  ] as const)(
    "selects the visible %s tasks and clears them",
    (scope, store) => {
      store.getState().setAvailableTasks(["visible-a", "visible-b"]);
      store.getState().selectTask("filtered-out");
      render(<SelectionControls scope={scope} />);
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:bulk.selectVisible" }),
      );
      expect(store.getState().selectedTaskIds).toEqual(
        new Set(["visible-a", "visible-b"]),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:bulk.clearSelection" }),
      );
      expect(store.getState().selectedTaskIds.size).toBe(0);
      expect(
        screen.queryByRole("button", { name: "tasks:bulk.clearSelection" }),
      ).not.toBeInTheDocument();
    },
  );
  it.each([100, 250, 500])("selects all %i visible tasks", (count) => {
    boardSelection
      .getState()
      .setAvailableTasks(
        Array.from({ length: count }, (_, index) => String(index)),
      );
    render(<SelectionControls />);
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:bulk.selectVisible" }),
    );
    expect(boardSelection.getState().selectedTaskIds.size).toBe(count);
  });
});
