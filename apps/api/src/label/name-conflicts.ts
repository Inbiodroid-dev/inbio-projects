import { and, eq, isNull, sql } from "drizzle-orm";
import type db from "../database";
import { labelTable } from "../database/schema";
import { ApiError } from "../errors/api-error";
import { labelNameKey } from "./name";

export type LabelRow = typeof labelTable.$inferSelect;
type LabelDatabase = Pick<typeof db, "select" | "execute">;

/**
 * Cross-scope uniqueness cannot be a database constraint: a workspace label
 * and a project label never share an index. Callers serialize on this lock
 * while they check and write.
 */
export async function lockLabelName(
  database: Pick<typeof db, "execute">,
  workspaceId: string,
  name: string,
) {
  await database.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`label-name:${workspaceId}:${labelNameKey(name)}`}, 0))`,
  );
}

export function findCatalogLabelsByName(
  database: LabelDatabase,
  workspaceId: string,
  name: string,
) {
  return database
    .select()
    .from(labelTable)
    .where(
      and(
        eq(labelTable.workspaceId, workspaceId),
        isNull(labelTable.taskId),
        sql`lower(btrim(${labelTable.name})) = ${labelNameKey(name)}`,
      ),
    );
}

function nameConflict(message: string, matches: LabelRow[]) {
  return new ApiError(409, {
    message,
    code: "LABEL_NAME_CONFLICT",
    conflicts: matches.map((match) => ({
      labelId: match.id,
      projectId: match.projectId,
    })),
  });
}

/**
 * A workspace label wins over a project label with the same name. Throws when
 * `projectId` (null for a workspace label) would collide across scopes.
 */
export function assertNoScopeConflict(
  matches: LabelRow[],
  projectId: string | null,
) {
  if (projectId !== null) {
    const workspaceMatch = matches.find((match) => match.projectId === null);
    if (workspaceMatch)
      throw nameConflict(
        "A workspace label already uses this name; use it instead",
        [workspaceMatch],
      );
    return;
  }
  const projectMatches = matches.filter((match) => match.projectId !== null);
  if (projectMatches.length > 0)
    throw nameConflict(
      "Projects already have a label with this name; move it to the workspace instead",
      projectMatches,
    );
}

/** Creating is idempotent inside one scope: the existing label is reused. */
export function resolveCreateName(
  matches: LabelRow[],
  projectId: string | null,
): LabelRow | undefined {
  const sameScope = matches.find((match) => match.projectId === projectId);
  if (sameScope) return sameScope;
  assertNoScopeConflict(matches, projectId);
  return undefined;
}

/** Renaming never reuses another label, so any clash is an error. */
export function assertRenameAllowed(
  matches: LabelRow[],
  projectId: string | null,
  selfId: string,
) {
  const others = matches.filter((match) => match.id !== selfId);
  const sameScope = others.find((match) => match.projectId === projectId);
  if (sameScope)
    throw nameConflict("A label with this name already exists", [sameScope]);
  assertNoScopeConflict(others, projectId);
}
