/** Mirrors the API's branch helpers so what users copy is what Kaneo links. */
function slugify(text: string | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
}

export function generateBranchName(
  pattern: string,
  projectSlug: string | undefined,
  taskNumber: number | null | undefined,
  taskTitle: string | undefined,
): string {
  if (!projectSlug || !taskNumber) return "";
  return pattern
    .replace("{slug}", projectSlug.toLowerCase())
    .replace("{number}", taskNumber.toString())
    .replace("{title}", slugify(taskTitle));
}

const TEMPLATE_CHARACTERS = /^[A-Za-z0-9._/{}-]+$/;

/** Why a branch template would be rejected, or null when it is valid. */
export function branchTemplateError(
  template: string,
): "required" | "number" | "characters" | null {
  const value = template.trim();
  if (!value) return "required";
  if (!TEMPLATE_CHARACTERS.test(value)) return "characters";
  if (value.split("{number}").length !== 2) return "number";
  return null;
}

/**
 * The task number a custom expression links a branch to: its first group,
 * case-insensitive. "invalid" when the expression cannot link anything.
 */
export function matchBranchRegex(
  pattern: string,
  branch: string,
): number | null | "invalid" {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "i");
    if (new RegExp(`${pattern}|`).exec("")!.length < 2) return "invalid";
  } catch {
    return "invalid";
  }
  const number = Number.parseInt(branch.match(regex)?.[1] ?? "", 10);
  return Number.isNaN(number) ? null : number;
}
