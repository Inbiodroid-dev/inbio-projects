import { Effect, Option } from "effect";
import { Argument, Command, Flag } from "effect/cli";
import { sendProjectBulk } from "../../api/bulk-project.js";
import { InvalidArgument } from "../../errors/errors.js";
import { emit } from "../../output/emit.js";
import { readImportSource } from "../../transfer/read-import-source.js";
import { ApiLayer } from "../api-layer.js";

export const runProjectBulk = Effect.fn("command.task.projectBulk")(function* (
  method: "POST" | "PATCH",
  options: {
    file: string;
    project: string;
    dryRun: boolean;
    idempotencyKey: Option.Option<string>;
  },
) {
  const source = yield* readImportSource(options.file);
  const document = yield* Effect.try({
    try: () => JSON.parse(source) as unknown,
    catch: () =>
      new InvalidArgument({ message: "The batch file is not valid JSON." }),
  });
  const raw = Array.isArray(document) ? { tasks: document } : document;
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray((raw as { tasks?: unknown }).tasks)
  )
    return yield* new InvalidArgument({
      message:
        "The batch must be an array of tasks or an object with a tasks array.",
    });
  const body = { ...raw, ...(options.dryRun ? { dryRun: true } : {}) } as {
    tasks: unknown[];
    dryRun?: boolean;
  };
  if (body.tasks.length < 1 || body.tasks.length > 500)
    return yield* new InvalidArgument({
      message: "The batch must contain between 1 and 500 tasks.",
    });
  const key = Option.getOrUndefined(options.idempotencyKey);
  if (!body.dryRun && !key?.trim())
    return yield* new InvalidArgument({
      message: "An idempotency key is required for execution.",
      hint: "Supply --idempotency-key and reuse it with the same payload when retrying.",
    });
  const result = yield* sendProjectBulk(method, options.project, body, key);
  yield* emit(result, (_ui, value) =>
    JSON.stringify(value, null, 2).split("\n"),
  );
});

function bulkCommand(
  name: string,
  method: "POST" | "PATCH",
  description: string,
) {
  return Command.make(
    name,
    {
      file: Argument.String("file").pipe(
        Argument.withDescription("JSON batch file, or - for stdin"),
      ),
      project: Flag.String("project").pipe(
        Flag.withAlias("p"),
        Flag.withDescription("Project ID"),
      ),
      dryRun: Flag.Boolean("dry-run").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Validate without writing"),
      ),
      idempotencyKey: Flag.String("idempotency-key").pipe(
        Flag.optional,
        Flag.withDescription("Stable key for execution and retries"),
      ),
    },
    (options) => runProjectBulk(method, options),
  ).pipe(Command.withDescription(description), Command.provide(ApiLayer));
}
export const taskBulkCreate = bulkCommand(
  "bulk-create",
  "POST",
  "Create up to 500 tasks atomically from JSON",
);
export const taskBulkUpdate = bulkCommand(
  "bulk-update",
  "PATCH",
  "Update up to 500 tasks atomically from JSON",
);
