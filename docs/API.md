# HTTP API

Base URL: `http://localhost:3000/api`. Requests and responses are JSON. Every endpoint except `/health`, `/system` and `/employees` needs the demo identity header:

```
x-employee-id: E1001
```

Errors have the shape `{ "error": { "kind": "validation" | "permission" | "not_found" | "conflict" | "timeout" | "unavailable" | "auth" | "internal", "message": "..." } }` with status 400, 403, 404, 409, 504, 503, 401 or 500.

## System and identity

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| GET | `/system` | Active model (`demo` or `llm`), today's date, display settings |
| GET | `/employees` | Demo accounts for the identity switcher |
| GET | `/me` | Current employee profile, permissions, leave balances and forms they may use |
| GET | `/dashboard` | Counts by status, drafts, recent activity, frequently used forms, approvals waiting |

## Conversations and chat

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/conversations` | | Conversation history for the current employee |
| POST | `/conversations` | `{ title? }` | New conversation |
| GET | `/conversations/:id` | | Messages and the active workflow view |
| DELETE | `/conversations/:id` | | Archive |
| POST | `/conversations/:id/clear` | | Clear messages and model transcript (drafts are kept) |
| POST | `/conversations/:id/messages` | `{ text, clientMessageId?, attachmentIds? }` | Send a message. Runs the Pi agent. Returns `{ messages, workflow, run }`. Re-sending the same `clientMessageId` returns `{ duplicate: true }` |
| POST | `/conversations/:id/confirm` | `{ fingerprint }` | Record explicit confirmation of the form version the employee saw, then submit. Also used for Retry submission when the workflow is `failed` |
| POST | `/conversations/:id/actions/:action` | | `save_draft`, `cancel` or `request_approval`, executed through the governed tool executor |

`run` contains `runId`, `events` (tool calls with status and duration), `steps`, `toolCalls`, `retries`, `inputTokens`, `outputTokens`, `durationMs`, `mode`, `model`, `status` and `error`.

## Workflows

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/workflows/:id` | | Workflow view (fields, missing fields, errors, approval chain, confirmation fingerprint) |
| PATCH | `/workflows/:id/fields` | `{ fields: { key: value } }` | Edit fields from the preview. Invalidates an earlier confirmation |

## Attachments

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| POST | `/attachments` | `{ filename, mimeType, data }` (base64) | Upload (PDF, images, text, Office; 5 MB max) |
| GET | `/attachments/:id` | | Download (owner or an approver) |

## Applications

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/applications` | | The current employee's applications only |
| GET | `/applications/:id` | | Detail with approval chain and history (owner, approver on it, or admin) |
| POST | `/applications/:id/cancel` | `{ reason? }` | Cancel a draft or withdraw a pending application (owner only) |
| POST | `/applications/:id/resume` | `{ conversationId? }` | Restore a draft into a conversation (new one if omitted) |
| POST | `/applications/:id/respond` | `{ information }` | Answer an approver's information request |

## Approvals (permission `approvals.decide`)

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/approvals` | | Approvals assigned to the current approver |
| POST | `/approvals/:id/decision` | `{ decision: "approve" \| "reject" \| "request_info", comment? }` | Decide. A comment is required to reject or request information. A second decision on the same step returns 409 |

## Form templates

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/forms` | | Enabled templates, with `allowed` for the current employee |
| GET | `/admin/forms` | | All templates including disabled ones, and registered rule plugins (`admin.templates`) |
| POST | `/admin/forms` | template JSON | Create or replace a template; validated against the schema (`admin.templates`) |
| PATCH | `/admin/forms/:id/enabled` | `{ enabled }` | Enable or disable (`admin.templates`) |

## Monitoring (permission `admin.monitor`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/workflows` | All workflows with stage, status and metrics |
| GET | `/admin/workflows/:id` | Full state, stage trace, agent runs, tool executions, metrics |
| POST | `/admin/workflows/:id/retry` | Re-request approval for a submitted application whose approval request failed |
| GET | `/admin/logs` | Execution log. Query: `from`, `to`, `employeeId`, `workflowId`, `conversationId`, `runId`, `status`, `tool`, `eventType`, `limit`, `offset` |
| GET | `/admin/runs/:id` | Ordered trace of one agent run |
| GET | `/admin/metrics` | Success and failure rates, averages, completion and failure breakdowns |
| GET | `/admin/metrics/export?format=csv\|json` | Per-workflow metrics export |

## Settings (permission `admin.settings`)

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/admin/settings` | | All settings groups plus the active model |
| PUT | `/admin/settings/:group` | partial group | Groups: `agent`, `simulation`, `dev`, `leave_policy`, `holidays`, `approvers`. Validated with Zod |
| POST | `/admin/reset-db` | | Delete all data and reload the demo data |

## Agent tools

These are exposed to the model through Pi Agent Core. Each goes through the governance preflight described in ARCHITECTURE.md.

`list_form_templates`, `get_form_template`, `start_workflow`, `update_form_fields`, `get_employee_profile`, `get_leave_balance`, `check_leave_policy`, `calculate_leave_days`, `check_date_conflicts`, `validate_form`, `save_draft`, `get_draft`, `resume_draft`, `submit_leave_application`, `submit_business_form`, `request_manager_approval`, `get_application_status`, `list_employee_applications`, `cancel_workflow`, `provide_additional_info`.
