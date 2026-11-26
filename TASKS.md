# Tasks

## Backend

### B1 · Approval rules

`api/src/routes/test/b1-approval.spec.ts`

The approval endpoint (`POST /tasks/:taskId/steps/:stepId/approval`) currently accepts every request.

- A step that has already been decided cannot be decided again: `409`. Also `409` if the task is no longer `IN_PROGRESS`.
- A non-empty `comment` is required for a `REJECTED` decision: `400`.
- `404` if the step doesn't belong to that task. It must not be possible to decide on another team's task.

### B2 · Approval link by email

`api/src/routes/test/b2-email-approval.spec.ts`

Supervisors aren't always in front of the dashboard. We want them to be able to approve or reject a waiting step through a link in an email.

- When a `POST /tasks/:taskId/steps/:stepId/approval/email` `{ to }` request comes in, an email should be sent to that address: the step's question and `Approve: <link>`, `Reject: <link>` lines. Send the email with `src/lib/mailer.ts`; in development, emails are printed to the console.
- The decision should not be applied as soon as the link is opened. A confirmation page should open first, and the decision should be applied when the form on that page is submitted. The person opening the link won't have a dashboard session.
- Links should be valid for 10 minutes and single-use. When a new link is sent, the old one should become invalid. The token must not be stored in plain text in the database.
- An invalid, expired or used link should return `400`. Also `400` if the step has been decided from the dashboard in the meantime.

### B3 · Task cost

`api/src/routes/test/b3-cost.spec.ts`

The agent writes every LLM call to the `LLMLog` table, along with the model used and the token counts. Model prices are entered through `/model-pricings` (USD per 1M tokens). We want to see how much a task costs us.

- `GET /tasks/:taskId/cost` should return the task's call count, token counts and cost. The same information should also come step by step.
- When a model's price changes, the cost of past calls should not change. The new price should apply only to later calls.
- Calls to a model with no price entered must not be counted as free. These calls should not be added to the cost, and should be shown separately as `unpricedCalls`.

### B4 · Tools

`api/src/routes/test/b4-tools.spec.ts`

Agents do their work with tools in external systems: shipping, CRM, ServiceNow and so on. The list of available tools is in `api/src/data/tools.json`. It also says which variables (`variables`) each tool needs, which of them are required (`required`), and which are secret (`secret`, for example an API key). We won't actually run the tools. This task is about managing which agent uses which tool with which settings.

**Design the data model yourself.** You decide which tables are needed, the relations and the constraints; the tests only look at the API behaviour.

1. `GET /tools` should return the tool list.
2. A tool can be enabled **for the team** (`PUT /tools/:toolId/team`) and disabled (`DELETE /tools/:toolId/team`). A tool enabled for the team can be used by all of the team's agents.
3. A tool can also be enabled **for a single agent only** (`PUT /agents/:agentId/tools/:toolId`) and disabled (`DELETE /agents/:agentId/tools/:toolId`).
4. Variables can be entered with `{ value }` at the team level (`PUT /tools/:toolId/variables/:key`) or at the agent level (`PUT /agents/:agentId/tools/:toolId/variables/:key`). The agent's value overrides the team's value. When the agent-level value is deleted (`DELETE` on the same path), the team's value comes back. A variable the tool doesn't define should return `400`.
5. `GET /agents/:agentId/tools` should return the tools the agent can use. For each tool, the following should be visible: where the tool was enabled from (`TEAM` / `AGENT`), the effective values of the variables and where each value comes from, and the required variables that haven't been entered (`missingVariables`). The value of a secret variable must never be returned in any response; only whether it has been entered should be visible.
6. Repeating the same operation (enabling the same tool a second time, entering the same variable again) must not duplicate records.
7. Another team's agent should return `404`. One team's variables must not be visible to another team.

## Frontend

### F1 · Approval list and decision

`dashboard/src/pages/approvals.tsx`

- List the steps waiting for approval on the Approvals page (`GET /approvals`). Each row should show the task description, agent, step, confidence score and how long the step has been waiting. Loading, error and empty states should each be handled separately.
- For the selected step, show the question, the proposed result and the task's previous steps. The supervisor should be able to choose **Approve** or **Reject**; when Reject is chosen, a comment field should open and it must not be submittable empty. The button should be disabled while the request is in progress.
- Show errors clearly. Think about what should happen when a `409` comes back, i.e. when someone else has decided on the step.

### F2 · Optimistic update

The step should be removed from the list as soon as the decision is made. If the request fails, the step should come back to the list and the user should notice it. Try it with `bun run dev:chaos`.

### F3 · Live updates

The `APPROVAL_REQUESTED` and `APPROVAL_RESOLVED` events (`GET /events`, `src/events.ts`) should be reflected in the list. When a decision is made in another tab, the step should be removed from here too. A step must not appear twice in the list, and live updates must not conflict with F2.

### F4 · Performance page

`dashboard/src/pages/performance.tsx`

The team lead wants to see how their team and its agents are doing on a single page. The data you need is ready in the `/statistics` endpoints (see the API table); this is not a backend task.

- There should be a date range selection at the top of the page (last 7 days, last 30 days). Everything on the page should be shown for this range.
- The team's summary numbers: total tasks, completed, failed, and steps that needed a human (that required approval).
- Charts: daily task counts (completed and failed) and the daily rate of steps that needed a human.
- Agent table: for each agent, the task count, completion rate, human-needed rate, average confidence score and token usage.
- When an agent is selected, the same page should show that agent's statistics; when the selection is cleared, it should go back to the team view.
- Choose the chart library yourself.

### F5 · Agent tool settings

`dashboard/src/pages/agentTools.tsx`

A settings screen for the tools in B4. The API is as described in B4. If B4 hasn't been done on the backend, `MOCK_TOOLS=1 bun run dev` starts a ready-made in-memory version of B4.

- When an agent is selected, the tools the agent can use and each tool's variables should be visible. It should be clear whether the tool was enabled from the team or for the agent.
- A value coming from the team should appear as "from team" on the agent screen. A different value can be entered for the agent, and it should be possible to go back to the team's value in a single action.
- The value of secret variables must never be shown on screen. Only whether it has been entered should be visible, and a new value can be typed.
- Missing required variables should be shown prominently.
- If the user switches to another agent while there are unsaved changes, they should be warned.

## Infrastructure

### D1 · Docker

- There should be a single `compose.yaml` in the project root, and `docker compose up --build` should bring up the whole project. Where the Dockerfiles go and how many there are is your decision. At http://localhost:3000 it should be possible to log in with `admin` / `admin`, and the Tasks and Approvals pages should work.
- The API and the dashboard should be separate services. They should run like in production, not with development servers (`vite`, `bun --watch`): the dashboard should be built and served with link's server (`@canmingir/link/server`). This server forwards requests starting with `/api` to the API.
- The settings in the README (`SIMULATE_EVERY_MS`, `PUBLIC_URL`, `CHAOS` …) should be changeable without rebuilding the image.
- The dashboard must not start accepting requests before the API is ready.
- When only the code changes, rebuilding should be fast; dependencies should not be reinstalled from scratch every time.

### D2 · CI pipeline

Add a GitHub Actions workflow that tests, builds and publishes the images from D1. Nothing is deployed to a real server and no real registry is used.

- The workflow runs only when a pull request is merged into `main`.
- It installs dependencies, runs lint, typecheck and tests, then pushes both images to a registry running inside the workflow (a `registry:2` service container), tagged with the commit SHA.
- If any check fails, no image is pushed. Since the backend tests are red until the B tasks are done, the pipeline is expected to stop before pushing.
- Instead of a real deployment, after pushing, the same job pulls the images back from that registry, starts them with `docker compose`, and runs a smoke test.
- Builds should reuse a cache so that a run with only code changes is fast.

## Bonus

- **UI for backend tasks:** Make a backend task you've done usable from the dashboard. For example, a "Send by email" button on the approval details for B2, or a cost breakdown on the task details for B3. B4's UI is already F5.
- **Keyboard and accessibility:** On the Approvals page, navigation with `j`/`k` and decisions with `a`/`r`.

### Shared bonus · Live task stream with WebSocket

The Tasks page currently polls every 5 seconds. `/events` is one-way and doesn't separate teams.

- **Backend:** Add a WebSocket endpoint (any library). The user should be authenticated when the connection is established and should only receive their own team's events. The client should be able to subscribe to a specific task and receive that task's steps as they are written.
- **Frontend:** The Tasks page should use this connection instead of polling. In the task details, steps should appear as they are written. If the connection drops, it should reconnect and not miss the changes in between.
