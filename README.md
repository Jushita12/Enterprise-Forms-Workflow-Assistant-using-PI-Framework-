# Enterprise Forms & Workflow Assistant

An internal company chatbot that helps employees complete HR and business forms by talking to it. It runs entirely on your machine: SQLite database, simulated company services, demo identities and a React dashboard. The agent runs on Pi Agent Core (`@mariozechner/pi-agent-core`) from Mario Zechner's pi-mono project.

> Development / demo environment. Identities are simulated with a dropdown and there is no real authentication. Every backend operation still checks permissions on the server.

## Open the application

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Jushita12/Enterprise-Forms-Workflow-Assistant-using-PI-Framework-?quickstart=1)

Click **Open in GitHub Codespaces**. Codespaces installs the dependencies and starts the full application automatically; its port-forwarded browser URL opens the same React UI and Fastify API served by `npm start`.

### Deploy a live demo on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Jushita12/Enterprise-Forms-Workflow-Assistant-using-PI-Framework-)

GitHub Pages cannot run this application's Fastify API or SQLite database, so its repository page is not the application. Use **Deploy to Render** to create the full-stack app; after deployment, open the `onrender.com` URL shown in the Render dashboard. This free demo uses simulated identities and sample data only: it has no real authentication, so anyone with the URL can use every demo identity, including the admin. Do not enter real or sensitive information. Data on the free service may be lost when the service restarts or redeploys.

## Quick start

Requirements: Node.js 20.19 or newer (tested on Node 22) and npm.

```bash
npm install
npm start
```

`npm start` builds the web app, creates `data/app.db` with demo data on first run, starts the server on http://localhost:3000 and opens your browser. No API key or other infrastructure is needed: without a key the assistant runs in demo mode (see below).

Other commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | API with auto-reload on :3000 and Vite dev server with hot reload on http://localhost:5173 |
| `npm run serve` | Start the server only (serves the last build from `dist/web`) |
| `npm test` | Run the automated test suite (41 tests, about 7 seconds) |
| `npm run typecheck` | TypeScript type check for server, web and tests |
| `npm run db:reset` | Delete the database and reload demo data (also available in Settings) |

## Using a real model

Copy `.env.example` to `.env` and set a provider key, for example:

```bash
ANTHROPIC_API_KEY=sk-ant-...
LLM_PROVIDER=anthropic
LLM_MODEL=claude-sonnet-4-5
```

Any provider and model id that `@mariozechner/pi-ai` knows works (`openai` / `gpt-4.1-mini`, `google` / `gemini-2.5-flash`, and so on). Keys are only read from environment variables. `AGENT_MODE=auto` (the default) uses the model when a key exists and demo mode otherwise; `llm` forces the model; `demo` forces demo mode. Mode, model, temperature and limits can also be changed at runtime in Settings.

## Demo mode

Demo mode registers a deterministic model with pi-ai's built-in faux provider. Pi Agent Core runs it exactly like a real LLM: it reads the same system prompt, transcript and tool results, and answers with text or real tool calls. The agent loop, tool validation, `beforeToolCall` governance, retries, approvals and logging all run unchanged. Its language understanding is rule-based, so it handles the documented phrasings well but is not as flexible as a real model.

## Demo accounts

Switch identity with the dropdown at the top right.

| ID | Name | Purpose |
| --- | --- | --- |
| E1001 | Aisha Rahman, Engineering | Normal employee with plenty of leave |
| E1002 | Ben Carter, Sales | Only 1.5 days of annual leave left; has a pending leave that overlaps early January |
| E1003 | Chloe Tan, Finance | On probation: every request needs manager and HR approval |
| E1004 | Daniel Okafor, Operations | Contractor: no access to IT access requests or expense claims |
| M2001 | Grace Lim | Manager of E1001 and E1002, can approve |
| M2002 | Henry Park | Manager of E1003 and E1004, can approve |
| A9001 | Priya Nair | Administrator and IT Security / HR / Finance approver; sees Monitor, Logs and Settings |

## Things to try

1. As Aisha, open AI Assistant and type: `I want to apply for annual leave next Monday and Tuesday for my sister's wedding`. Answer the contact question, check the preview on the right, edit a field, then press Confirm & submit.
2. As Ben, ask for annual leave from 15 to 17 December. The assistant reports the insufficient balance and suggests unpaid leave.
3. As Aisha: `I need admin access to AWS from tomorrow until 31 January for the cloud migration project next quarter`. It asks the conditional admin justification question and routes approval to Grace, then Priya.
4. Switch to Grace, open Approvals and approve. Switch back to Aisha: the conversation shows the update and the workflow continues at the IT Security step.
5. Start a form, then open a new conversation and type `I started a leave application yesterday. Can I continue it?`.
6. As Priya, go to Settings, enable a simulated failure (for example "Timeout after success"), submit something, and look at Workflow Monitor and Agent Execution Logs to see the retry and the duplicate prevention.
7. As Priya, add a template in Form Templates with New template. The example Training Request works in the assistant straight away.

## What's in the box

- Four configurable forms: HR Leave Application, IT Access Request, General Business Request and Business Expense Claim. Fields, conditions and approval rules live in JSON (`server/config/forms`) and are stored in SQLite, so admins can add or edit forms without code changes.
- Leave policy and holiday calendar are configuration (`server/config/policies`, editable in Settings): balance checks, overlap detection, backdating limits, weekend and holiday exclusion, attachment and emergency-contact rules, approval thresholds.
- Explicit confirmation before any submission, enforced by the harness rather than by the prompt.
- Approval chains that pause the workflow and resume it at the right step after a decision, without repeating side effects.
- Automatic draft saving, resume from any conversation, and recovery after a server restart.
- Idempotent submissions, bounded retries for transient failures and a failure simulator.
- Workflow monitor with stage traces and metrics (exportable as CSV or JSON), and a filterable execution log with per-run traces. Sensitive values are redacted.

## Package versions

| Package | Version |
| --- | --- |
| @mariozechner/pi-agent-core | 0.73.1 |
| @mariozechner/pi-ai | 0.73.1 |
| fastify | 5.12.8 |
| better-sqlite3 | 13.2.0 |
| zod | 4.6.7 |
| react / react-dom | 19.3.1 |
| vite | 8.4.2 |
| tailwindcss | 4.3.5 |
| vitest | 5.1.2 |
| typescript | 5.9.3 |

All versions are pinned in `package.json`.

## Further documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the Pi runtime, harness, workflow engine and services fit together
- [docs/API.md](docs/API.md): HTTP API reference
- [docs/TESTING.md](docs/TESTING.md): which test covers which requirement

## Limitations

- Authentication is simulated. The `x-employee-id` header is trusted, so a public deployment is for sample data only; anyone with the URL can use every demo identity. Do not enter real or sensitive information.
- The automated tests run in demo mode. The real-LLM path was checked up to the provider call (an invalid key produces a clean error and a saved form), but a full conversation with a live model was not run during development because no API key was available.
- Demo-mode language understanding is rule-based. Unusual phrasing may need a second try; a real model removes that limit.
- Per-conversation locking and the agent session cache are in-process, so run a single server instance.
