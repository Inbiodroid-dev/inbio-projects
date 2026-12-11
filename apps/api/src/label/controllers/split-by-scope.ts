import type { LabelRow } from "../name-conflicts";

export function splitByScope(labels: LabelRow[]) {
  return {
    project: labels.filter((label) => label.projectId !== null),
    workspace: labels.filter((label) => label.projectId === null),
  };
}
