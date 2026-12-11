import { describe, expect, it } from "vite-plus/test";
import { matchBranchRegex } from "./branch-name";
import {
  buildBranchTemplate,
  buildRecognitionRegex,
  parseBranchTemplate,
  parseRecognition,
  templateRegex,
} from "./branch-template";

const parts = {
  prefix: "feat/",
  slug: true,
  title: true,
  separator: "-" as const,
};

describe("branch template blocks", () => {
  it("builds the template from its blocks", () => {
    expect(buildBranchTemplate(parts)).toBe("feat/{slug}-{number}-{title}");
    expect(
      buildBranchTemplate({ ...parts, prefix: "", slug: false, title: false }),
    ).toBe("{number}");
  });

  it.each([
    "{slug}-{number}",
    "{slug}-{number}-{title}",
    "{number}-{title}",
    "feature/{slug}-{number}",
    "fix/{number}-{title}",
    "axel/{slug}_{number}_{title}",
  ])("reads %s back into blocks", (template) => {
    const parsed = parseBranchTemplate(template);
    expect(parsed).not.toBeNull();
    expect(buildBranchTemplate(parsed!)).toBe(template);
  });

  it.each(["{number}-{slug}", "{slug}-{number}.{title}", "no-number"])(
    "leaves %s to advanced mode",
    (template) => {
      expect(parseBranchTemplate(template)).toBeNull();
    },
  );
});

describe("branch recognition", () => {
  it("needs no expression when only the template's prefix links", () => {
    expect(
      buildRecognitionRegex(parts, "SGF", { prefixes: [], anyPrefix: false }),
    ).toBeNull();
  });

  it("links the chosen prefixes and nothing else", () => {
    const regex = buildRecognitionRegex(parts, "SGF", {
      prefixes: ["fix/"],
      anyPrefix: false,
    })!;
    expect(matchBranchRegex(regex, "feat/sgf-2-subtarea-1")).toBe(2);
    expect(matchBranchRegex(regex, "FIX/SGF-2")).toBe(2);
    expect(matchBranchRegex(regex, "chore/sgf-2")).toBeNull();
    expect(matchBranchRegex(regex, "fix/sgf-23")).toBe(23);
  });

  it("links any prefix only next to the project key", () => {
    const regex = buildRecognitionRegex(parts, "SGF", {
      prefixes: [],
      anyPrefix: true,
    })!;
    expect(matchBranchRegex(regex, "axel/sgf-2")).toBe(2);
    expect(matchBranchRegex(regex, "sgf-2")).toBe(2);
    expect(matchBranchRegex(regex, "release-2024")).toBeNull();
    expect(
      buildRecognitionRegex({ ...parts, slug: false }, "SGF", {
        prefixes: [],
        anyPrefix: true,
      }),
    ).toBeNull();
  });

  it("reads a generated expression back into checkboxes", () => {
    for (const recognition of [
      { prefixes: ["fix/", "chore/"], anyPrefix: false },
      { prefixes: [], anyPrefix: true },
    ]) {
      const regex = buildRecognitionRegex(parts, "SGF", recognition);
      expect(parseRecognition(regex, parts, "SGF")).toEqual(recognition);
    }
    expect(parseRecognition(null, parts, "SGF")).toEqual({
      prefixes: [],
      anyPrefix: false,
    });
  });

  it("leaves a hand-written expression to advanced mode", () => {
    expect(
      parseRecognition("^(?:feat|fix)/cp-(\\d+)", parts, "SGF"),
    ).toBeNull();
  });

  it("matches the template the way the API does", () => {
    const regex = templateRegex("feat/{slug}-{number}-{title}", "SGF");
    expect(matchBranchRegex(regex, "feat/sgf-2-subtarea-1")).toBe(2);
    expect(matchBranchRegex(regex, "fix/sgf-2")).toBeNull();
  });
});
