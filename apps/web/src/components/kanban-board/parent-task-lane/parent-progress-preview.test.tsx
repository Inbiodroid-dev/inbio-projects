import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SubtaskSegment } from "@/lib/parent-status";
import type Task from "@/types/task";
import type { ParentTaskGroup } from "../task-groups";
import { ParentProgressPreview } from "./parent-progress-preview";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key} ${JSON.stringify(options)}` : key,
  }),
}));

const group = {
  parent: { id: "p1", number: 8, title: "Create the API" } as Task,
  children: [],
  completed: 1,
  total: 4,
} satisfies ParentTaskGroup;

const segment = (
  slug: string,
  name: string,
  count: number,
  overrides: Partial<SubtaskSegment> = {},
): SubtaskSegment => ({
  slug,
  name,
  count,
  percent: (count / 4) * 100,
  color: "rgb(1, 1, 1)",
  isFinal: false,
  isInitial: false,
  ...overrides,
});

afterEach(cleanup);

describe("ParentProgressPreview", () => {
  it("lists every status with its share and count, and the done percentage", () => {
    render(
      <ParentProgressPreview
        group={group}
        segments={[
          segment("to-do", "To do", 2, { isInitial: true }),
          segment("in-review", "In review", 1),
          segment("done", "Done", 1, { isFinal: true }),
        ]}
      />,
    );

    expect(
      screen.getByText(/^25%/, { selector: "span.text-base" }),
    ).toBeDefined();
    expect(screen.getByText("To do")).toBeDefined();
    expect(screen.getByText("50%")).toBeDefined();
    expect(screen.getByText("In review")).toBeDefined();
  });
});
