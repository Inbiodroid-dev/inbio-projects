import { asc, eq } from "drizzle-orm";
import db from "../../database";
import { taskCollaboratorTable, userTable } from "../../database/schema";

export async function listTaskCollaborators(
  taskId: string,
  database: Pick<typeof db, "select"> = db,
) {
  return database
    .select({
      id: userTable.id,
      name: userTable.name,
      image: userTable.image,
    })
    .from(taskCollaboratorTable)
    .innerJoin(userTable, eq(taskCollaboratorTable.userId, userTable.id))
    .where(eq(taskCollaboratorTable.taskId, taskId))
    .orderBy(asc(taskCollaboratorTable.createdAt), asc(userTable.id));
}
