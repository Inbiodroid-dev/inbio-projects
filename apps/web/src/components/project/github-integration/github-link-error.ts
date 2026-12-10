/** better-auth reports a failed account link as ?error=<code> on the return URL. */
export type GithubLinkError =
  | { kind: "alreadyLinked" }
  | { kind: "emailMismatch" }
  | { kind: "generic"; code: string };

export function readGithubLinkError(search: string): GithubLinkError | null {
  const code = new URLSearchParams(search).get("error");
  if (!code) return null;
  if (code === "account_already_linked_to_different_user")
    return { kind: "alreadyLinked" };
  if (code === "email_doesn't_match") return { kind: "emailMismatch" };
  return { kind: "generic", code };
}

/** The same URL without the error parameters, so a reload does not repeat the message. */
export function withoutGithubLinkError(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  return url.toString();
}
