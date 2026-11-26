import { and, asc, eq, gt, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  customFieldDefinitionTable,
  customFieldValueTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import type { z } from "../../openapi";
import { planOptionEdit } from "../option-edit";
import type { updateCustomFieldBody } from "../schema";

const VALUE_BATCH_SIZE = 500;

async function updateCustomField(
  id: string,
  input: z.infer<typeof updateCustomFieldBody>,
) {
  const updated = await db.transaction(async (tx) => {
    // The lock keeps two edits of the same field from interleaving.
    const [field] = await tx
      .select()
      .from(customFieldDefinitionTable)
      .where(eq(customFieldDefinitionTable.id, id))
      .for("update");

    if (!field) {
      throw new HTTPException(404, { message: "Custom field not found" });
    }

    if (
      input.updatedAt !== undefined &&
      field.updatedAt.toISOString() !== input.updatedAt
    ) {
      throw new HTTPException(409, {
        message: "This field has changed since it was loaded",
      });
    }

    let options = field.options;
    let defaultValue = field.defaultValue;

    if (input.options !== undefined) {
      const plan = planOptionEdit(
        field.type,
        Array.isArray(field.options) ? (field.options as string[]) : [],
        input.options,
      );

      defaultValue = plan.replace(field.defaultValue);

      // Page through the values so memory stays bounded however many tasks use the field.
      let cursor: string | undefined;
      while (plan.needsMigration) {
        const values = await tx
          .select({
            id: customFieldValueTable.id,
            value: customFieldValueTable.value,
          })
          .from(customFieldValueTable)
          .where(
            and(
              eq(customFieldValueTable.fieldId, id),
              cursor ? gt(customFieldValueTable.id, cursor) : undefined,
            ),
          )
          .orderBy(asc(customFieldValueTable.id))
          .limit(VALUE_BATCH_SIZE)
          .for("update");

        const last = values.at(-1);
        if (!last) break;

        const changed = values
          .map((row) => ({ id: row.id, before: row.value }))
          .map((row) => ({ ...row, value: plan.replace(row.before) }))
          .filter((row) => row.before !== row.value);

        if (changed.length > 0) {
          const rows = changed.map(
            (row) => sql`(${row.id}::text, ${row.value}::text)`,
          );
          await tx.execute(sql`
            UPDATE ${customFieldValueTable} AS target
            SET value = changes.value
            FROM (VALUES ${sql.join(rows, sql`, `)}) AS changes(id, value)
            WHERE target.id = changes.id
          `);
        }

        cursor = last.id;
      }

      options = plan.options;
    }

    const [result] = await tx
      .update(customFieldDefinitionTable)
      .set({ name: input.name ?? field.name, options, defaultValue })
      .where(eq(customFieldDefinitionTable.id, id))
      .returning();

    if (!result) {
      throw new HTTPException(404, { message: "Custom field not found" });
    }

    return result;
  });

  await publishEvent("custom-field.updated", { projectId: updated.projectId });

  return updated;
}

export default updateCustomField;
