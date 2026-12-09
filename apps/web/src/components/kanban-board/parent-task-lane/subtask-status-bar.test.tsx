import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SubtaskSegment } from "@/lib/parent-status";
import { SubtaskStatusBar } from "./subtask-status-bar";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// jsdom drops values that are not valid CSS colors.
const colors: Record<string, string> = {
  "in-progress": "rgb(1, 1, 1)",
  "in-review": "rgb(2, 2, 2)",
  done: "rgb(3, 3, 3)",
};

const segment = (
  slug: string,
  overrides: Partial<SubtaskSegment> = {},
): SubtaskSegment => ({
  slug,
  name: slug,
  isFinal: false,
  isInitial: false,
  color: colors[slug] ?? "rgb(9, 9, 9)",
  count: 1,
  percent: 25,
  ...overrides,
});

afterEach(cleanup);

describe("SubtaskStatusBar", () => {
  it("fills from the left with done, then review, then in progress", () => {
    render(
      <SubtaskStatusBar
        segments={[
          segment("to-do", { isInitial: true }),
          segment("in-progress"),
          segment("in-review"),
          segment("done", { isFinal: true }),
        ]}
      />,
    );

    const filled = Array.from(screen.getByRole("img").children).map(
      (child) => (child as HTMLElement).style.backgroundColor,
    );
    expect(filled).toEqual(["rgb(3, 3, 3)", "rgb(2, 2, 2)", "rgb(1, 1, 1)"]);
  });

  it("softens unfinished stages and leaves not-started work as empty rail", () => {
    render(
      <SubtaskStatusBar
        segments={[
          segment("to-do", { isInitial: true }),
          segment("in-review"),
          segment("done", { isFinal: true }),
        ]}
      />,
    );

    const [done, review] = Array.from(screen.getByRole("img").children).map(
      (child) => (child as HTMLElement).style.opacity,
    );
    expect(done).toBe("1");
    expect(review).toBe("0.5");
    expect(screen.getByRole("img").children).toHaveLength(2);
  });
});
