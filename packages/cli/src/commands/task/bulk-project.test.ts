import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer, Option, Result } from "effect";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { KaneoApiLayer } from "../../api/kaneo-api.js";
import { CliEnvironmentLive } from "../../services/cli-environment.js";
import {
  captureOutput,
  fakeHttpClient,
  json,
  memoryConfigStore,
  testSession,
  type RecordedRequest,
} from "../../testing/test-layers.js";
import { runProjectBulk } from "./bulk-project.js";
const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});
async function execute(
  content: string,
  method: "POST" | "PATCH",
  dryRun: boolean,
  key?: string,
) {
  const dir = await mkdtemp(join(tmpdir(), "kaneo-bulk-test-"));
  dirs.push(dir);
  const file = join(dir, "batch.json");
  await writeFile(file, content);
  const recorded: RecordedRequest[] = [];
  const api = KaneoApiLayer.pipe(
    Layer.provide(
      Layer.mergeAll(
        fakeHttpClient(
          () => json({ success: true, dryRun, tasks: [] }),
          recorded,
        ),
        testSession(),
        memoryConfigStore().layer,
      ),
    ),
  );
  const output = captureOutput();
  const effect = runProjectBulk(method, {
    file,
    project: "project-id",
    dryRun,
    idempotencyKey: Option.fromNullishOr(key),
  }).pipe(
    Effect.provide(Layer.mergeAll(api, output.layer, CliEnvironmentLive)),
  );
  const result = await Effect.runPromise(Effect.result(effect));
  return { result, recorded, stdout: output.stdout };
}
describe("project bulk commands", () => {
  it("reads and sends a creation batch with its stable key", async () => {
    const tasks = [
      {
        clientId: "a",
        title: "title",
        status: "to-do",
        priority: "low",
        description: "",
      },
      {
        clientId: "child-a",
        title: "child a",
        status: "to-do",
        priority: "low",
        description: "",
        parent: { clientId: "a" },
      },
      {
        clientId: "child-b",
        title: "child b",
        status: "to-do",
        priority: "low",
        description: "",
        parent: { clientId: "b" },
      },
      {
        clientId: "b",
        title: "second parent",
        status: "to-do",
        priority: "low",
        description: "",
      },
    ];
    const result = await execute(
      JSON.stringify({ tasks }),
      "POST",
      false,
      "same-key",
    );
    expect(Result.isSuccess(result.result)).toBe(true);
    expect(result.recorded).toHaveLength(1);
    expect(result.recorded[0]).toMatchObject({
      method: "POST",
      body: { tasks },
      idempotencyKey: "same-key",
    });
    expect(JSON.parse(result.stdout[0]!)).toMatchObject({ success: true });
  });
  it("sends dry-run updates without a key", async () => {
    const tasks = [{ taskId: "t", changes: { dueDate: null } }];
    const result = await execute(JSON.stringify(tasks), "PATCH", true);
    expect(result.recorded).toHaveLength(1);
    expect(result.recorded[0]).toMatchObject({
      method: "PATCH",
      body: { tasks, dryRun: true },
    });
    expect(result.recorded[0]?.idempotencyKey).toBeUndefined();
  });
  it("rejects invalid JSON and missing execution keys before any request", async () => {
    for (const [content, key] of [
      ["{", "key"],
      ["[]", "key"],
      ['[{"taskId":"t"}]', undefined],
    ] as const) {
      const result = await execute(content, "PATCH", false, key);
      expect(Result.isFailure(result.result)).toBe(true);
      expect(result.recorded).toHaveLength(0);
    }
  });
});
