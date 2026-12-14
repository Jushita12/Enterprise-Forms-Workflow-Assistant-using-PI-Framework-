# Architecture

The application has one rule that shapes everything else: the model understands language, but deterministic TypeScript owns the workflow. Form state, validation, policy, permissions, confirmation and submission are never left to the LLM.

```
 Browser (React + Tailwind)
   │  HTTP JSON, x-employee-id header (demo identity)
   ▼
 Fastify API  ─────────────────────────────── server/api/app.ts
   │
   ▼
 Chat orchestration (harness) ─────────────── server/harness/chat.ts
   │  dedupe, per-conversation lock, deterministic confirmation,
   │  fallbacks, metrics
   ▼
 Pi runtime wrapper ───────────────────────── server/agent/runtime.ts
   │  Agent per conversation (Pi Agent Core), model resolution,
   │  beforeToolCall hook, step limit, run timeout, event capture
   │
   ├── context.ts      system prompt with authoritative state, pruning
   ├── demo/           deterministic model for the pi-ai faux provider
   ▼
 Tool executor (governance) ───────────────── server/harness/executor.ts
   │  input validation, permissions, workflow preconditions,
   │  confirmation gate, loop/limit guard, timeout, retries, audit
   ▼
 Tools ────────────────────────────────────── server/tools/definitions.ts
   ▼
 Workflow engine ──────────────────────────── server/workflow/engine.ts
   │  state machine, evaluation, confirmation fingerprint,
   │  submission, approval resume
   ├── forms/        template schema, conditions, normalisation, rule plugins
   ▼
 Mock company services ────────────────────── server/services/*.ts
   │  employees, templates, applications, approvals, calendar,
   │  attachments, settings, failure simulation
   ▼
 SQLite (better-sqlite3) ──────────────────── server/db/*.ts
```

## Pi Agent Core usage

Checked against the published packages `@mariozechner/pi-agent-core@0.73.1` and `@mariozechner/pi-ai@0.73.1` (their README and `.d.ts` files).

- `new Agent({ initialState, convertToLlm, transformContext, streamFn, getApiKey, toolExecution: "sequential", sessionId })` creates one agent per conversation. The transcript (`agent.state.messages`) is stored in the `conversations` table and used to rebuild the agent after a restart.
- `agent.state.systemPrompt` is rebuilt on every run from the workflow store, so the model always sees the current form state.
- `agent.state.tools` receives `AgentTool` objects. Parameters are JSON Schema generated from the Zod input schemas (`z.toJSONSchema`), which Pi's validator accepts. Each `execute` calls the harness executor and throws on failure, as the Pi docs require, so Pi reports the error to the model with `isError: true`.
- `agent.beforeToolCall` runs the same governance preflight as the executor and returns `{ block: true, reason }` when a call is not allowed.
- `agent.subscribe()` collects `turn_start` (step counting and the max-steps abort), `message_end` (token usage, tool calls requested) and tool events for logging.
- `agent.abort()` enforces the step limit and the run timeout.
- `streamFn` wraps `streamSimple` from pi-ai to pass the configured temperature.
- Demo mode uses `registerFauxProvider` from pi-ai. Its response factory (`server/agent/demo/policy.ts`) receives the same `Context` a real provider would and returns assistant messages built with `fauxText` and `fauxToolCall`.

Nothing outside `server/agent/` imports Pi types. The rest of the code calls `agentRuntime.run()` and gets a plain result back, so the runtime could be swapped without touching workflows, rules or persistence.

## Responsibilities

| Responsibility | Where | Driven by |
| --- | --- | --- |
| Intent classification | Model picks `start_workflow(form_id)` from the form list and keywords in the system prompt | Model |
| Employee context | Profile fields pre-filled from the employee record; `get_employee_profile` tool | Deterministic |
| Workflow selection, template retrieval | `workflowEngine.start`, `templateService` | Deterministic |
| Slot extraction | Model calls `update_form_fields` with field keys from `field_specs` | Model |
| Normalisation | `forms/normalize.ts` (dates, options, numbers, files) | Deterministic |
| Missing fields, next question | `workflowEngine.evaluate` and `nextQuestion` | Deterministic |
| Conditional fields | `showWhen` and `requiredWhen` conditions in templates | Configuration |
| Field validation | Template `validation` block | Configuration |
| Business rules | Rule plugins (`forms/rules/leave.ts`) reading the leave policy and holiday settings | Configuration + code |
| Approval routing | Template `approvalRules`, rule plugin output, employee flags | Configuration |
| Human confirmation | Recorded only from the employee's button press or their own message text, tied to a SHA-256 fingerprint of the form | Deterministic |
| Submission | `submit_*` tools, idempotent backend call | Deterministic, gated |
| Response wording | Model, guided by `next_question` | Model |

## Workflow state

The authoritative state (`server/workflow/state.ts`) is stored as JSON in the `workflows` table, separate from the chat transcript. It holds the conversation, employee, form, stage, field values and their sources, missing and required fields, validation errors and warnings, approval chain, confirmation status and fingerprint, submission status, idempotency key and attempts, application reference, last tool and counters used for metrics.

Stages: `intent_detection → employee_retrieval → form_collection → validation → awaiting_confirmation → submitting → pending_approval / info_requested → completed`, plus `rejected`, `failed` and `cancelled`. Transitions are computed from the structured state, never from model output.

Each save also upserts a draft row in `applications`, so a form in progress is never lost and appears in My Applications.

## Confirmation and submission

1. When every required field is valid the engine moves to `awaiting_confirmation` and records a fingerprint of the visible field values.
2. Confirmation is recorded only by `chatService` when the employee presses Confirm & submit (the client sends the fingerprint it displayed) or sends a short affirmative message with no negation. The model cannot set it.
3. Editing any field changes the fingerprint and invalidates the confirmation.
4. `submit_leave_application` and `submit_business_form` are blocked by the harness unless the current fingerprint is confirmed. `workflowEngine.submit` checks again.
5. The idempotency key is derived from the workflow id and fingerprint. `applicationService.submit` returns the existing application for a known key, so a retry after "timeout after success" never creates a duplicate or deducts leave twice.
6. If the employee confirmed but the model did not call the submit tool, the harness runs it through the same governed executor.

## Approvals

`approvalService.requestApprovals` creates a chain (first step `pending`, later ones `waiting`). Decisions go through `approvalService.decide`, which checks the approver, refuses a second decision on the same step, and applies balance changes inside the same transaction. It emits an event that the workflow engine uses to move the workflow to the next stage and post a message into the employee's conversation. If the approval service fails after a successful submission, the application stays submitted and the approval can be re-requested by the employee (chat or button) or an administrator.

## Harness controls

| Control | Implementation |
| --- | --- |
| Input validation | Pi validates against JSON Schema; the executor validates again with Zod |
| Permissions | `permission` string and `authorize` function per tool; services re-check ownership |
| Workflow preconditions | `requires.activeWorkflow`, `requires.workflowType` |
| Confirmation gate | `requires.confirmation` plus the fingerprint check |
| Loop protection | Identical tool+arguments more than twice in one run is blocked |
| Execution limits | `maxSteps` per message (abort), `maxToolCallsPerRun`, `runTimeoutMs`, `toolTimeoutMs` |
| Retries | Only for transient error kinds (timeout, unavailable, invalid response, database), with exponential backoff, up to `retryLimit` |
| Duplicate prevention | Client message ids, per-conversation lock, idempotency keys, one decision per approval step |
| Context management | Last `contextMessages` transcript messages, cut at a user message; state comes from the store |

## Observability

- `execution_logs`: user messages, run start and end, every model response (stop reason, requested tools, token counts), tool calls, results, retries and blocks, validation results, confirmations, submissions, approvals, workflow resumes, security violations and errors. Inputs and outputs are redacted (phone numbers and emails masked, contact fields hidden).
- `tool_executions`: one row per tool call with attempts, duration and status.
- `agent_runs`: steps, tool calls, tokens, duration and status per message.
- `workflow_stages`: the ordered stage trace shown in the Workflow Monitor.
- Metrics per workflow (`server/workflow/metrics.ts`): agent time, average response time, steps, tool calls, retries, validation errors, clarification turns, tokens, completion, recovery and submission status. Exported from `/api/admin/metrics/export`.

No hidden model reasoning is requested or stored; `thinkingLevel` is `off`.

## Replacing the mock backend

Services in `server/services/` are the only code that touches company data. Each exposes plain async functions (`getProfile`, `getLeaveBalance`, `submit`, `requestApprovals`, ...). To connect real systems, reimplement those functions against the real APIs; tools, the engine and the agent do not change. `simulateBackend()` is the single wrapper that injects failures and can be removed or kept for testing.

## Adding a form

Add a JSON file to `server/config/forms` (loaded on the next database reset) or use New template in Form Templates (saved immediately). The schema is in `server/forms/types.ts`. If a form needs logic that conditions cannot express, write a rule plugin, register it in `server/forms/rules/index.ts` and list it in the template's `rules` array.
