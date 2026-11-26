# Supervised Inbox: Technical Interview Project

Hi! This project is a small application we will work on together during the live coding part of the technical interview. It is a heavily simplified model of our real product, GreyCollar, and is built on the same stack: [link-express](https://www.npmjs.com/package/@canmingir/link-express) on the backend and [link](https://www.npmjs.com/package/@canmingir/link) on the dashboard.

## Scenario

AI agents carry out customer service tasks (refunds, subscriptions, technical support…) **step by step**. Each step calls an LLM, and the LLM returns an output and a **confidence score** (0–1).

- If the confidence score is above `70%`, the step is completed and the agent moves on to the next step.
- If it is below, the step moves to the `WAITING_FOR_APPROVAL` state. A human supervisor **approves** (`APPROVED`) or **rejects** (`REJECTED`) the step's result.
- If approved, the task continues. If rejected, the task becomes `FAILED`.

```
Task ──▶ Step 1 ──▶ Step 2 ──▶ Step 3
              │ confidence < 0.7
              ▼
     WAITING_FOR_APPROVAL ──supervisor──▶ APPROVED ──▶ task continues
                                      └──▶ REJECTED ──▶ task FAILED
```

## Setup

Requirements: [Bun](https://bun.sh) 1.2+ and Node.js 20+. An in-memory SQLite database is used, so you don't need to install anything else.

```bash
bun install
bun run dev
```

- Dashboard: http://localhost:3000. Login: username `admin`, password `admin`. Select the **Telco Customer Service Team** project in the top right.
- API: http://localhost:4000
- Tests: `bun run test`. Initially **29 tests pass and 40 tests fail**. This is expected: the failing tests describe the backend tasks in [TASKS.md](TASKS.md). Details such as field names and error codes are in the test files. You can run a single task's tests with something like `cd api && bun run test -- b2`.

`sqlite3` is a native package. If the API fails with "Could not locate the bindings file" after installing, run `cd api && bun pm trust sqlite3`.

Demo data is loaded when the application starts. In addition, a new task is created every 20 seconds, so new steps waiting for approval keep arriving over time.

| Command                            | What it does                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `bun run dev:chaos`                | Approval and statistics endpoints slow down; POST requests and statistics requests fail with 500 25% of the time |
| `SIMULATE_EVERY_MS=0 bun run dev`  | Turns off automatic task generation                                                                              |
| `LLM_FAILURE_RATE=0.5 bun run dev` | The mock LLM fails more often                                                                                    |
| `LOG_SQL=1 bun run dev`            | Prints executed SQL queries to the console                                                                       |
| `MOCK_TOOLS=1 bun run dev`         | Serves B4's API from a ready-made in-memory version (for F5)                                                     |
| `PUBLIC_URL=… bun run dev`         | Address prefixed to the links in emails (default `http://localhost:4000`)                                        |

## Project structure

```
api/                       link-express backend (bun --watch server.ts)
  server.ts                link.init(config) → inbox layer → link.run
  config.ts                Settings (threshold, number of attempts, simulator…)
  src/layer.ts             Layer that adds the models, seeds and routes to link
  src/models/              Agent, Task, Step, LLMLog, ModelPricing
  src/functions/           Business logic: task, agent (runner + approval), llmLog, modelPricing
  src/routes/              Express routers, validation with Joi
  src/routes/test/         Jest + supertest tests
  src/lib/                 Mock LLM, parse, mailer, clock, event publishing
  src/data/tools.json      Tool list (B4)
  src/mocks/tools.ts       In-memory version of B4's API (`MOCK_TOOLS=1`, for F5)
  src/seeds/               Demo data

dashboard/                 link (React + MUI) dashboard
  config.ts, config.menu.ts, config.template.ts   link settings and menu
  routes.tsx               Connects pages to routes
  src/pages/               Pages: tasks, approvals (empty), agentTools (empty), performance (empty)
  src/layouts/             Page skeletons (Page)
  src/widgets/             Screen sections; you can look at TasksWidget as an example
  src/components/          Visual components that work only with props
  src/hooks/               Data fetching and state hooks
  src/api.ts               Typed API client (using link's http instance)
  src/events.ts            SSE (EventSource) helper function
```

### Dashboard layers

A screen on the dashboard is built in this order: **page → layout → widget → component**. Follow this structure when you write a new screen as well.

| Layer     | Folder            | What it does                                                                                                                    | What it doesn't do                                                              |
| --------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Page      | `src/pages/`      | Entry point of a route. Picks a layout and places widgets inside it.                                                            | Doesn't fetch data, doesn't hold state, has no visual details.                  |
| Layout    | `src/layouts/`    | The page skeleton: title, spacing, grid. Receives its content through `children`.                                               | Has no business logic or data fetching; doesn't know the widget inside it.      |
| Widget    | `src/widgets/`    | Owns a section of the screen. Fetches data through hooks, manages state and user actions, passes props to components.           | Doesn't touch other widgets' state.                                             |
| Component | `src/components/` | Works only with props. The same props always produce the same output. May hold its own visual state (open/closed, input value). | Doesn't call the API, doesn't fetch data with hooks, doesn't read global state. |

Data fetching and state logic live in the hooks under `src/hooks/` and are used by widgets. HTTP requests are made only through `src/api.ts`; shared types are in `src/types.ts`.

Example: `pages/tasks.tsx` → `layouts/Page` → `widgets/TasksWidget` → `components/TaskList`, `components/TaskDetails`.

**About the database:** Sequelize is used as the ORM (`@canmingir/link-express/sequelize` decorators). The database is created from scratch in memory on every start and the schema is generated from the models, so you don't need to write migrations. When you add a new model, don't forget to add it to `link.points.models` in `src/layer.ts`.

**Session:** On every request, `req.session.projectId` is the team selected by the logged-in user; agents, and therefore tasks, belong to a team. In tests the session is automatically set to the Telco team.

**Mock LLM:** Like real models, `src/lib/llm.ts` occasionally returns timeouts and 429 errors; the agent handles these itself. Each reply also includes the model name (`mock-small` or `mock-large`) and token counts; the demo data only has a price for `mock-small`.

**Tools:** The list of available tools is in `src/data/tools.json`.

## API

Every endpoint requires `Authorization: Bearer <token>` (the dashboard adds it itself). When called from the dashboard, they are prefixed with `/api`.

| Method     | Path                                             | Description                                                                                   |
| ---------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| GET        | `/tasks?status=&agentId=`                        | The team's tasks (newest first), with `effectiveStatus`                                       |
| POST       | `/tasks`                                         | `{ agentId, description, steps: string[] }`                                                   |
| GET        | `/tasks/:taskId`                                 | Task + agent                                                                                  |
| GET        | `/tasks/:taskId/steps`                           | The task's steps                                                                              |
| POST       | `/tasks/:taskId/steps/:stepId/approval`          | `{ decision: "APPROVED" \| "REJECTED", comment? }`                                            |
| GET        | `/approvals`                                     | Steps waiting for approval in the team                                                        |
| GET / POST | `/agents`                                        | The team's agents / new agent                                                                 |
| GET        | `/agents/:agentId`                               | A single agent                                                                                |
| GET / POST | `/model-pricings`                                | Model prices (USD per 1M tokens). POST updates the entry for the same `provider` + `model`    |
| GET        | `/statistics/summary?from=&to=&agentId=`         | Summary numbers: tasks, completed, failed, steps that needed a human                          |
| GET        | `/statistics/tasks/daily?from=&to=&agentId=`     | Daily completed and failed task counts                                                        |
| GET        | `/statistics/approvals/daily?from=&to=&agentId=` | Daily executed step and human-needed step counts                                              |
| GET        | `/statistics/agents?from=&to=`                   | Per agent: tasks, rates, average confidence score, tokens                                     |
| GET        | `/events`                                        | Server-Sent Events: `TASK_UPDATED`, `STEP_UPDATED`, `APPROVAL_REQUESTED`, `APPROVAL_RESOLVED` |

## Tasks

The tasks are in [TASKS.md](TASKS.md).
