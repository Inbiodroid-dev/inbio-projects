import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Recurrence } from "./form-state";
import RecurrenceRow from "./recurrence-row";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

afterEach(cleanup);

const recurrence = {
  id: "r1",
  frequency: "monthly",
  interval: 1,
  weekdays: [],
  monthDay: -1,
  endsAt: null,
  enabled: true,
  nextRunAt: "2026-02-01T09:00:00.000Z",
  template: { title: "Inventory" },
} as unknown as Recurrence;

const handlers = { onToggle: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };

describe("RecurrenceRow", () => {
  it("names the shortcut the rule corresponds to", () => {
    render(
      <RecurrenceRow
        recurrence={recurrence}
        canEdit
        canDelete
        busy={false}
        {...handlers}
      />,
    );
    expect(
      screen.getByText(/settings:recurrences\.preset\.monthEnd/),
    ).toBeTruthy();
  });

  it("pauses, edits and deletes through its controls", () => {
    render(
      <RecurrenceRow
        recurrence={recurrence}
        canEdit
        canDelete
        busy={false}
        {...handlers}
      />,
    );
    fireEvent.click(screen.getByRole("switch"));
    expect(handlers.onToggle).toHaveBeenCalledWith(false);
    fireEvent.click(
      screen.getByRole("button", { name: "settings:recurrences.edit" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "settings:recurrences.delete" }),
    );
    expect(handlers.onEdit).toHaveBeenCalled();
    expect(handlers.onDelete).toHaveBeenCalled();
  });

  it("hides edit and delete without permission and marks a paused one", () => {
    render(
      <RecurrenceRow
        recurrence={{ ...recurrence, enabled: false }}
        canEdit={false}
        canDelete={false}
        busy={false}
        {...handlers}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("settings:recurrences.paused")).toBeTruthy();
    expect(
      (screen.getByRole("switch") as HTMLElement).getAttribute("aria-disabled"),
    ).toBe("true");
  });
});
