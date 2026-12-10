import { describe, expect, it } from "vite-plus/test";
import {
  readGithubLinkError,
  withoutGithubLinkError,
} from "./github-link-error";

describe("readGithubLinkError", () => {
  it("reads the link failures people can fix", () => {
    expect(
      readGithubLinkError("?error=account_already_linked_to_different_user"),
    ).toEqual({ kind: "alreadyLinked" });
    expect(readGithubLinkError("?tab=x&error=email_doesn't_match")).toEqual({
      kind: "emailMismatch",
    });
    expect(readGithubLinkError("?error=unable_to_link_account")).toEqual({
      kind: "generic",
      code: "unable_to_link_account",
    });
    expect(readGithubLinkError("?tab=x")).toBeNull();
  });

  it("removes only the error parameters", () => {
    expect(
      withoutGithubLinkError(
        "https://kaneo.test/p?tab=github&error=x&error_description=y",
      ),
    ).toBe("https://kaneo.test/p?tab=github");
  });
});
