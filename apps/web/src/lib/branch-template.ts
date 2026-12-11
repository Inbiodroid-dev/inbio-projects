/**
 * The branch template and the expression that links branches, as the blocks
 * people pick instead of writing them. Both are still saved as the same two
 * strings, so the API and existing branches see no difference.
 */
export const TEMPLATE_PREFIXES = ["", "feat/", "fix/", "feature/"] as const;
export const RECOGNIZED_PREFIXES = [
  "feat/",
  "fix/",
  "feature/",
  "chore/",
  "hotfix/",
] as const;

export type BranchSeparator = "-" | "_";
export type BranchTemplateParts = {
  prefix: string;
  slug: boolean;
  title: boolean;
  separator: BranchSeparator;
};
export type BranchRecognition = { prefixes: string[]; anyPrefix: boolean };

const PREFIX_CHARACTERS = /^[A-Za-z0-9._/-]*$/;

export function isValidPrefix(prefix: string) {
  return PREFIX_CHARACTERS.test(prefix);
}

export function buildBranchTemplate(parts: BranchTemplateParts) {
  const tokens = [
    parts.slug ? "{slug}" : null,
    "{number}",
    parts.title ? "{title}" : null,
  ].filter(Boolean);
  return parts.prefix + tokens.join(parts.separator);
}

/** The blocks behind a saved template, or null when only advanced mode can show it. */
export function parseBranchTemplate(
  template: string,
): BranchTemplateParts | null {
  const value = template.trim();
  const start = value.indexOf("{");
  if (start < 0) return null;
  const prefix = value.slice(0, start);
  if (!isValidPrefix(prefix)) return null;
  for (const separator of ["-", "_"] as const)
    for (const slug of [true, false])
      for (const title of [false, true]) {
        const parts = { prefix, slug, title, separator };
        if (buildBranchTemplate(parts) === value) return parts;
      }
  return null;
}

const escapeRegex = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The project key and number that every recognized branch carries. */
function recognitionBody(parts: BranchTemplateParts, projectSlug: string) {
  const slug = parts.slug
    ? escapeRegex(projectSlug.toLowerCase()) + escapeRegex(parts.separator)
    : "";
  return `${slug}(\\d+)(?:\\D.*)?$`;
}

/**
 * The expression that also links the chosen prefixes, or null when the
 * template alone is enough. "Any prefix" needs the project key: without it any
 * branch ending in a number would link.
 */
export function buildRecognitionRegex(
  parts: BranchTemplateParts,
  projectSlug: string,
  recognition: BranchRecognition,
): string | null {
  const body = recognitionBody(parts, projectSlug);
  if (recognition.anyPrefix && parts.slug) return `^(?:.*[/_-])?${body}`;
  const extra = recognition.prefixes.filter(
    (prefix) => prefix !== parts.prefix,
  );
  if (extra.length === 0) return null;
  const prefixes = [parts.prefix, ...extra].map(escapeRegex).join("|");
  return `^(?:${prefixes})${body}`;
}

/** The checkboxes behind a saved expression, or null when only advanced mode can show it. */
export function parseRecognition(
  regex: string | null | undefined,
  parts: BranchTemplateParts,
  projectSlug: string,
): BranchRecognition | null {
  const value = regex?.trim();
  if (!value) return { prefixes: [], anyPrefix: false };
  const any = { prefixes: [], anyPrefix: true };
  if (buildRecognitionRegex(parts, projectSlug, any) === value) return any;
  const group = value.match(/^\^\(\?:([^()]*)\)/)?.[1];
  if (group === undefined) return null;
  const prefixes = group
    .split("|")
    .map((prefix) => prefix.replace(/\\(.)/g, "$1"))
    .filter((prefix) => prefix !== parts.prefix);
  const recognition = { prefixes, anyPrefix: false };
  return buildRecognitionRegex(parts, projectSlug, recognition) === value
    ? recognition
    : null;
}

/** The expression the API builds from a template, to test branches against it. */
export function templateRegex(template: string, projectSlug: string) {
  const pattern = escapeRegex(template.trim())
    .replace("\\{slug\\}", escapeRegex(projectSlug.toLowerCase()))
    .replace("\\{number\\}", "(\\d+)")
    .replace("\\{title\\}", "([a-z0-9-]*)");
  return `^${pattern}(?:-.*)?$`;
}
