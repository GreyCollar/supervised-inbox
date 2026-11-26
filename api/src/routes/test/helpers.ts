import * as link from "@canmingir/link-express/link";
import { Agent } from "../../models";
import type { Model, ModelStatic } from "sequelize";
import llm, {
  type Scripted,
  type ScriptedLLM,
  scriptedLLM,
} from "../../lib/llm";
import type { Mail } from "../../lib/mailer";
import agentFn from "../../functions/agent";
import clock from "../../lib/clock";
import config from "../../../config";
import events from "../../lib/events";
import inbox from "../../layer";
import mailer from "../../lib/mailer";
import mockTools from "../../mocks/tools";
import platform from "@canmingir/link-express";
import request from "supertest";

export const TEAM_ID = "add6dfa4-45ba-4da2-bc5c-5a529610b52f";
export const OTHER_TEAM_ID = "e6d4744d-a11b-4c75-acad-e24a02903729";
export const AVA = "7490da4c-f8f9-4d6b-8f38-0bd6970dbfbf";
export const KEREM = "e461d7e8-7c09-4a73-ae85-5491601d87a8";
export const LEIA = "fd572e22-4396-4d4d-b7b0-d42e43b72eec";

const defaults = { ...config.agent };

let app: link.App | null = null;
let snapshot: [ModelStatic<Model>, Record<string, unknown>[]][] = [];

export interface Harness {
  http: ReturnType<typeof request>;
  llm: ScriptedLLM;
  sleeps: number[];
  outbox: Mail[];
}

export const reply = (output: string, confidence: number): Scripted => ({
  text: JSON.stringify({ output, confidence }),
});

async function start() {
  if (app) return;
  app = await link.init({ ...config, server: { listen: false }, quiet: true });
  await app.use(inbox({ demo: false }));
  await app.start();
  snapshot = await Promise.all(
    Object.values(Agent.sequelize!.models).map(
      async (model): Promise<[ModelStatic<Model>, Record<string, unknown>[]]> => [
        model,
        (await model.findAll()).map((row) => row.get({ plain: true })),
      ]
    )
  );
}

async function reset() {
  await agentFn.task.whenIdle();
  const sequelize = Agent.sequelize!;
  await sequelize.query("PRAGMA foreign_keys = OFF");
  for (const model of Object.values(sequelize.models)) {
    await model.destroy({ where: {}, force: true });
  }
  for (const [model, rows] of snapshot) {
    if (rows.length) await model.bulkCreate(rows);
  }
  await sequelize.query("PRAGMA foreign_keys = ON");
  mockTools.reset();
  events.clear();
  Object.assign(config.agent, defaults);
  process.env.PROJECT_ID = TEAM_ID;
}

export async function setup(responses: Scripted[]): Promise<Harness> {
  await start();
  await reset();

  const scripted = scriptedLLM(responses);
  const sleeps: number[] = [];
  const outbox: Mail[] = [];

  llm.use(scripted);
  clock.use(async (ms) => {
    sleeps.push(ms);
  });
  mailer.use(async (mail) => {
    outbox.push(mail);
  });

  return { http: request(platform.express), llm: scripted, sleeps, outbox };
}

export function asTeam(teamId: string) {
  process.env.PROJECT_ID = teamId;
}

export async function teardown() {
  await agentFn.task.whenIdle();
  await app?.stop();
  link.release();
  app = null;
}

export function fakeDate() {
  jest.useFakeTimers({
    doNotFake: [
      "nextTick",
      "setImmediate",
      "clearImmediate",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "queueMicrotask",
      "hrtime",
      "performance",
    ],
  });
}

export async function whenIdle() {
  await agentFn.task.whenIdle();
}

export interface StepJson {
  id: string;
  taskId: string;
  position: number;
  action: string;
  status: string;
  result: string | null;
  confidence: number | null;
  attempts: number;
  error: string | null;
  comment: string | null;
  decidedBy: string | null;
  parameters: { question?: string };
}

export interface TaskJson {
  id: string;
  description: string;
  status: string;
  agentId: string;
  result: string | null;
  steps: StepJson[];
}

export interface ApprovalJson {
  taskId: string;
  stepId: string;
  action: string;
  question: string | null;
  result: string | null;
  confidence: number | null;
}

export async function getTask(h: Harness, taskId: string): Promise<TaskJson> {
  const task = await h.http.get(`/tasks/${taskId}`);
  if (task.status !== 200)
    throw new Error(`GET /tasks/${taskId} returned ${task.status}`);
  const steps = await h.http.get(`/tasks/${taskId}/steps`);
  return { ...task.body, steps: steps.body };
}

export async function runTask(
  h: Harness,
  steps: string[],
  {
    description = "Test task",
    agentId = AVA,
  }: { description?: string; agentId?: string } = {}
): Promise<TaskJson> {
  const res = await h.http.post("/tasks").send({ agentId, description, steps });
  if (res.status !== 200)
    throw new Error(
      `POST /tasks returned ${res.status}: ${JSON.stringify(res.body)}`
    );
  await whenIdle();
  return getTask(h, res.body.id);
}

export async function approvals(h: Harness): Promise<ApprovalJson[]> {
  const res = await h.http.get("/approvals");
  if (res.status !== 200)
    throw new Error(`GET /approvals returned ${res.status}`);
  return res.body;
}

export function approve(
  h: Harness,
  taskId: string,
  stepId: string,
  body: object
) {
  return h.http.post(`/tasks/${taskId}/steps/${stepId}/approval`).send(body);
}
