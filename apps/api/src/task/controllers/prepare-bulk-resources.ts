import { chunks } from "./bulk-chunks";
import { and, asc, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import {
  assetTable,
  customFieldDefinitionTable,
  labelTable,
  taskRelationTable,
  taskTable,
} from "../../database/schema";
import { extractAssetIds } from "../../storage/cleanup-assets";
import { prepareBulkCustomFields } from "./prepare-bulk-custom-fields";
import type { prepareBulkTasks } from "./prepare-bulk-tasks";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Tasks = ReturnType<typeof prepareBulkTasks>;
type Label = Pick<
  typeof labelTable.$inferSelect,
  | "id"
  | "name"
  | "color"
  | "workspaceId"
  | "projectId"
  | "taskId"
  | "deletionStartedAt"
>;
type Asset = Pick<
  typeof assetTable.$inferSelect,
  "id" | "projectId" | "createdBy" | "surface" | "taskId"
>;
type Parent = Pick<
  typeof taskTable.$inferSelect,
  "id" | "projectId" | "userId" | "integrationId"
>;

export function selectBulkDraftAssets(tasks: Tasks): Map<string, string[]> {
  const ownerById = new Map<string, string>();
  const byTask = new Map<string, string[]>();
  for (const task of tasks) {
    const referenced = extractAssetIds(task.description);
    const ids = (task.draftAssetIds ?? []).filter((id) => referenced.has(id));
    for (const id of ids) {
      if (ownerById.has(id) && ownerById.get(id) !== task.clientId)
        throw new HTTPException(400, {
          message: `Draft asset ${id} is referenced by multiple tasks`,
        });
      ownerById.set(id, task.clientId);
    }
    byTask.set(task.clientId, ids);
  }
  return byTask;
}

export function validateBulkLabels(
  ids: string[],
  labels: Label[],
  workspaceId: string,
  projectId: string,
): Map<string, Label> {
  const byId = new Map(labels.map((label) => [label.id, label]));
  for (const id of ids) {
    const label = byId.get(id);
    if (!label || label.workspaceId !== workspaceId || label.taskId !== null)
      throw new HTTPException(400, {
        message: `Label ${id} is unavailable in this workspace`,
      });
    if (label.projectId && label.projectId !== projectId)
      throw new HTTPException(400, {
        message: `Label ${id} belongs to another project`,
      });
    if (label.deletionStartedAt)
      throw new HTTPException(409, { message: `Label ${id} is being deleted` });
  }
  return byId;
}

export function validateBulkAssets(
  ids: string[],
  assets: Asset[],
  projectId: string,
  userId: string,
): void {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  for (const id of ids) {
    const asset = byId.get(id);
    if (
      !asset ||
      asset.projectId !== projectId ||
      asset.createdBy !== userId ||
      asset.surface !== "draft" ||
      asset.taskId !== null
    )
      throw new HTTPException(400, {
        message: `Draft asset ${id} is unavailable`,
      });
  }
}

export function validateBulkParents(
  ids: string[],
  parents: Parent[],
  childIds: Set<string>,
  projectId: string,
): Map<string, Parent> {
  const byId = new Map(parents.map((parent) => [parent.id, parent]));
  for (const id of ids) {
    const parent = byId.get(id);
    if (!parent || parent.projectId !== projectId)
      throw new HTTPException(404, {
        message: "Parent task not found in project",
      });
    if (childIds.has(id))
      throw new HTTPException(400, {
        message: `Subtask ${id} cannot be a parent`,
      });
  }
  return byId;
}

/** Locks existing resources in a stable order; callers must revalidate on execution after a dry run. */
export async function prepareBulkResources<
  T extends ReturnType<typeof prepareBulkTasks>[number],
>(
  tx: Transaction,
  tasks: T[],
  projectId: string,
  workspaceId: string,
  userId: string,
) {
  const drafts = selectBulkDraftAssets(tasks);
  const labelIds = [
    ...new Set(tasks.flatMap((task) => task.labelIds ?? [])),
  ].sort();
  const assetIds = [...new Set([...drafts.values()].flat())].sort();
  const parentIds = [
    ...new Set(
      tasks.flatMap((task) =>
        task.parent && "taskId" in task.parent ? [task.parent.taskId] : [],
      ),
    ),
  ].sort();
  const definitions = await tx
    .select()
    .from(customFieldDefinitionTable)
    .where(eq(customFieldDefinitionTable.projectId, projectId))
    .orderBy(asc(customFieldDefinitionTable.id))
    .for("share");
  const fields = new Map(
    tasks.map((task) => [
      task.clientId,
      prepareBulkCustomFields(definitions, task.customFields),
    ]),
  );
  const labels: Label[] = [];
  for (const chunk of chunks(labelIds))
    labels.push(
      ...(await tx
        .select()
        .from(labelTable)
        .where(inArray(labelTable.id, chunk))
        .orderBy(asc(labelTable.id))
        .for("share")),
    );
  const labelsById = validateBulkLabels(
    labelIds,
    labels,
    workspaceId,
    projectId,
  );
  const assets: Asset[] = [];
  for (const chunk of chunks(assetIds))
    assets.push(
      ...(await tx
        .select()
        .from(assetTable)
        .where(inArray(assetTable.id, chunk))
        .orderBy(asc(assetTable.id))
        .for("update")),
    );
  validateBulkAssets(assetIds, assets, projectId, userId);
  const parents: Parent[] = [];
  for (const chunk of chunks(parentIds))
    parents.push(
      ...(await tx
        .select({
          id: taskTable.id,
          projectId: taskTable.projectId,
          userId: taskTable.userId,
          integrationId: taskTable.integrationId,
        })
        .from(taskTable)
        .where(
          and(inArray(taskTable.id, chunk), eq(taskTable.projectId, projectId)),
        )
        .orderBy(asc(taskTable.id))
        .for("update")),
    );
  const relations: { id: string }[] = [];
  for (const chunk of chunks(parentIds))
    relations.push(
      ...(await tx
        .select({ id: taskRelationTable.targetTaskId })
        .from(taskRelationTable)
        .where(
          and(
            eq(taskRelationTable.relationType, "subtask"),
            inArray(taskRelationTable.targetTaskId, chunk),
          ),
        )),
    );
  const parentsById = validateBulkParents(
    parentIds,
    parents,
    new Set(relations.map((relation) => relation.id)),
    projectId,
  );
  validateBulkLabelNames(tasks, labelsById);
  return tasks.map((task) => ({
    ...task,
    customFields: fields.get(task.clientId)!,
    labels: (task.labelIds ?? []).map((id) => labelsById.get(id)!),
    draftAssetIds: drafts.get(task.clientId)!,
    persistentParent:
      task.parent && "taskId" in task.parent
        ? parentsById.get(task.parent.taskId)!
        : undefined,
  }));
}

export function validateBulkLabelNames(
  tasks: { labelIds?: string[] }[],
  labelsById: Map<string, Label>,
) {
  for (const task of tasks) {
    const names = new Set<string>();
    for (const id of task.labelIds ?? []) {
      const name = labelsById.get(id)!.name;
      if (names.has(name))
        throw new HTTPException(409, {
          message: `Duplicate label name: ${name}`,
        });
      names.add(name);
    }
  }
}
