# Kaneo MCP server

[`@kaneo/mcp`](https://www.npmjs.com/package/@kaneo/mcp) is the official MCP (Model Context Protocol) server for [Kaneo](https://kaneo.app), the open source project management platform. It is maintained in the [usekaneo/kaneo](https://github.com/usekaneo/kaneo) monorepo and published to npm by the Kaneo team.

It runs over stdio, signs in with Kaneo's device flow, and then calls the Kaneo API with a bearer token. The package lives in `packages/mcp` in this monorepo and exposes the `kaneo-mcp` CLI.

> **Tip:** Every Kaneo instance also ships a built-in HTTP MCP endpoint at `/api/mcp`. If your MCP client supports Streamable HTTP transport (e.g. Claude Code), you can connect directly without this package. See the [MCP docs](https://kaneo.app/docs/core/integrations/mcp) for details.

## Prerequisites

- Node.js 24+
- A running Kaneo API (for example `http://localhost:1337`) and web app (for device approval UI).

Kaneo allows `kaneo-cli` and `kaneo-mcp` by default, so you usually do not need extra server configuration.

If you want to run this server with a different client ID, allow it on the Kaneo server:

```bash
DEVICE_AUTH_CLIENT_IDS=kaneo-cli,kaneo-mcp,your-client-id
```

## Environment

| Variable | Description |
|----------|-------------|
| `KANEO_API_URL` | Kaneo API origin (default `http://localhost:1337`). Do not include `/api`. |
| `KANEO_MCP_CLIENT_ID` | Device-flow client id (default `kaneo-mcp`). Must match `DEVICE_AUTH_CLIENT_IDS` on the server. |
| `KANEO_API_KEY` | **Optional.** A Kaneo API key (create one under Settings → Account → Developer). When set, the server authenticates with it as a Bearer token and skips the interactive device flow. Use this for headless/Docker setups. |

## Install

**Recommended (no global install):** run the interactive installer with npx:

```bash
npx @kaneo/mcp
```

npm downloads the package, then an **interactive menu** (arrow keys + Enter) asks **where** to register the server (Cursor user-wide, Cursor project, Claude Desktop, or a custom JSON path). It then merges a `mcpServers` entry that points at this package’s `dist/index.js` with your current Node binary.

In a normal terminal, `npx @kaneo/mcp` and `kaneo-mcp` with no subcommand both start the installer. When the process is **not** attached to a TTY (for example when Cursor launches the MCP server with a pipe), the same entry runs the stdio MCP server instead.

To run the server manually from a shell (for example to debug stdio), use:

```bash
npx @kaneo/mcp serve
```

If you prefer a global install:

```bash
npm install -g @kaneo/mcp
kaneo-mcp
```

(`kaneo-mcp install` is the same installer with an explicit subcommand.)

Non-interactive example (Cursor user config, skip overwrite prompts):

```bash
kaneo-mcp install --target cursor-user -y
```

Point at a self-hosted API when generating the config:

```bash
kaneo-mcp install --target cursor-user -y --api-url https://kaneo.example.com
```

See all options:

```bash
kaneo-mcp install --help
```

If you are currently inside the local `packages/mcp` package directory, npm may resolve the local workspace package instead of the published one and fail to expose the bin. In that case, either run `npx` from outside `packages/mcp`, or use a local build:

```bash
node dist/index.js
```

The published package includes `dist/`. `prepublishOnly` runs the build before publish.

## Develop from source

From the repo root:

```bash
pnpm install
pnpm --filter @kaneo/mcp run build
pnpm --filter @kaneo/mcp run start
pnpm --filter @kaneo/mcp run test
```

Or run it from the package directory:

```bash
pnpm -C packages/mcp run build
```

The CLI entry points to `./dist/index.js`. Use `npx @kaneo/mcp` or `kaneo-mcp` after a global install so your IDE config points at the resolved path.

## Authentication

On the first tool call that needs Kaneo, the server:

1. Requests a device code from `POST /api/auth/device/code`
2. Prints the verification URL and user code to `stderr`
3. Tries to open the browser
4. Polls `POST /api/auth/device/token` until approved
5. Stores the access token at `~/.config/kaneo-mcp/credentials.json` with mode `0600`

### Non-interactive (API key)

For headless or sandboxed environments where opening a browser is impractical, set `KANEO_API_KEY` to a key created under Settings → Account → Developer. The server sends it as a Bearer token on every request and skips the device flow entirely, so no token is cached to disk.

## Tools

- Session: `whoami`, `list_workspaces`, `list_workspace_members`, `list_notifications`
- Search: `search`
- Projects: `list_projects`, `get_project`, `create_project`, `update_project`, `update_project_lead`, `get_ownership_gaps`, `list_project_columns`
- Tasks: `list_tasks`, `list_assigned_tasks`, `get_task`, `get_task_by_ticket_id`, `create_task`, `create_subtask`, `update_task`, `delete_task`, `move_task`, `add_task_collaborators`, `remove_task_collaborator`, `list_task_activity`
- Time entries: `list_task_time_entries`, `get_time_entry`, `create_time_entry`, `update_time_entry`
- Comments: `list_task_comments`, `create_task_comment`, `update_task_comment`, `delete_task_comment`
- Labels: `list_workspace_labels`, `list_project_labels`, `create_label` (workspace), `create_project_label`, `update_label`, `move_project_label_to_workspace`, `attach_label_to_task`, `detach_label_from_task`, `delete_label`
- Task relations: `create_task_relation`, `get_task_relations`, `delete_task_relation`
- Custom fields: `list_custom_fields`, `create_custom_field`, `update_custom_field`, `delete_custom_field`, `get_task_custom_fields`, `set_task_custom_field`

Use `list_project_columns` to find board column slugs. To create a backlog task, call `create_task` with `status: "planned"`; `list_tasks` with that status returns it in `data.plannedTasks`. Use `update_task` with a column slug to move it to the board, and with `status: "planned"` to return it to the backlog. Follow the pagination metadata to retrieve every task. Status changes preserve dates and require task update permission. A task with subtasks cannot change status directly: its status is derived from its subtasks.

Use `get_task_by_ticket_id` with a key such as `KAN-12` to fetch a task directly; pass `workspaceId` or `projectId` if the key is ambiguous. `list_workspace_members` resolves the user IDs the assignee tools expect. Time entries have no delete endpoint on the API, so there is no
`delete_time_entry` tool.

Workspace label definitions require the corresponding `label:create`, `label:update`, or `label:delete` permission. Owners and admins have these by default; members do not. Custom roles may grant them. Use `attach_label_to_task` and `detach_label_from_task` to apply existing labels with `task:update`. Project label management still requires `project:update`.

### Custom fields

Custom fields are columns a project defines for its tasks (text, number, date, dropdown, multiselect or yes/no), each holding one value per task.

- Filter `list_tasks` by a project custom field using both `customFieldId` and `customFieldValue`: for example, find the ID of “Mes planeado” with `list_custom_fields`, then pass that ID and `customFieldValue: "Marzo"`. Values match exactly and case-sensitively; for multiselect, pass one complete option. Numbers match their stored text (`1` differs from `1.0`). An empty value matches a stored empty value, not a missing value.
- `list_custom_fields` returns a project's definitions, including the field IDs and option lists the other tools need. `get_task_custom_fields` reads one task's values.
- `create_task` and `create_subtask` accept `customFields` as `{ fieldId, value }` pairs; `set_task_custom_field` changes one value later. Values are always strings: numbers as `"2.5"`, yes/no as `"true"` or `"false"`, dates as ISO 8601, and a multiselect as a JSON array string such as `"[\"a\",\"b\"]"`.
- `update_custom_field` renames a field or edits a dropdown or multiselect's options. Send the complete option list and give each existing option its `originalValue`, so renaming an option also rewrites the values already saved on tasks. An option still in use cannot be removed. The type and the required setting cannot be changed.
- `delete_custom_field` permanently erases the field and its value on every task of the project. It needs the `project:update` permission and an explicit `confirm: true`, which an assistant should only send after you approved that exact deletion.

### Parent tasks and subtasks

Tasks are one level deep: a parent task has subtasks; a subtask has a single
parent and no subtasks of its own.

- `create_task` creates a parent task; `create_subtask` creates a subtask under an existing parent in one step.
- `update_task` accepts `isParentTask`, plus status, assignee (`userId`) and due date. A task cannot become a subtask by being updated.
- `list_tasks` filters by `parentTaskId` and `isParentTask`; `get_task` returns `parentTask` and `subtasks`.
- `delete_task` on a parent also deletes its subtasks.
- Every task has an assignee. `create_task` requires `userId`, and `update_task` can change it but never clear it. A subtask always has its parent's assignee: `create_subtask` has no `userId`, and changing a parent's assignee changes its subtasks too.
- Collaborators are the people helping next to the assignee. Pass `collaboratorIds` to `create_task` or `create_subtask`, use `add_task_collaborators` and `remove_task_collaborator` later, filter `list_tasks` with `collaboratorId`, and use `list_assigned_tasks` with `role` (`assignee` or `collaborator`) for the caller's own tasks. `get_task` returns the collaborators.
- `list_project_repositories` lists the GitHub repositories connected to a project. When a project connects several, pass one's `id` as `integrationId` to `create_task`, `create_subtask` or each `bulk_create_tasks` item to choose the repository that receives the task's issue, or `null` for no issue. When omitted, a subtask uses its parent's repository, and a project with a single repository uses that one; with several, no issue is created.
- Every project has a lead. `create_project` requires `leadId`; `update_project_lead` changes it (only the workspace owner or the current lead can). `get_ownership_gaps` lists projects without a lead and the open tasks without an assignee, for work created before these rules.

## Releasing

Bump `version` in `packages/mcp/package.json` and merge to `main`. The [publish workflow](../../.github/workflows/publish-mcp.yml) runs the package tests, publishes the new version to npm, and creates a `mcp-v<version>` GitHub release. Nothing is published while the version stays the same, so tool changes reach npm only once the version is bumped.

Publishing a GitHub release manually also works: tag it `mcp-v<version>` with the tag version matching `packages/mcp/package.json` on the tagged commit.

For atomic project batches, use `bulk_create_tasks` and `bulk_update_tasks` with up to 500 tasks, an optional `dryRun`, and a caller-supplied `idempotencyKey` for execution. Reuse the same key and payload on retry. See the [bulk task guide](https://kaneo.app/docs/api-reference/bulk-tasks) for parent references, permissions and examples.
