import { describe, expect, it } from "vite-plus/test";
import type Task from "@/types/task";
import type { ParentTaskGroup } from "../task-groups";
import { filterParentGroups } from "./filter-parent-groups";

const group = (number: number | null, title: string) =>
  ({
    parent: { id: `p${number}`, number, title } as Task,
    children: [],
    completed: 0,
    total: 0,
  }) satisfies ParentTaskGroup;

const groups = [
  group(8, "Create the API"),
  group(12, "Design the board"),
  group(null, "Release notes"),
];

const titles = (query: string) =>
  filterParentGroups(groups, query).map(({ parent }) => parent.title);

describe("filterParentGroups", () => {
  it("returns every parent for an empty query", () => {
    expect(filterParentGroups(groups, "  ")).toBe(groups);
  });

  it("matches the title regardless of case", () => {
    expect(titles("DESIGN")).toEqual(["Design the board"]);
  });

  it("matches the number with or without the hash", () => {
    expect(titles("#8")).toEqual(["Create the API"]);
    expect(titles("12")).toEqual(["Design the board"]);
    expect(titles("#1")).toEqual(["Design the board"]);
  });

  it("requires every word to match", () => {
    expect(titles("the api")).toEqual(["Create the API"]);
    expect(titles("the zzz")).toEqual([]);
  });

  it("does not match a lone hash against every numbered parent", () => {
    expect(titles("#")).toEqual(groups.map(({ parent }) => parent.title));
  });
});
