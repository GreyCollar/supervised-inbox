import Agent from "../models/Agent";
import Joi from "joi";
import express from "express";
import requireTeam from "../lib/team";

const DAY = 24 * 60 * 60 * 1000;

interface Profile {
  daily: number;
  failRate: number;
  stepsPerTask: number;
  humanRate: number;
  confidence: number;
}

const profiles: Record<string, Profile> = {
  "7490da4c-f8f9-4d6b-8f38-0bd6970dbfbf": {
    daily: 9,
    failRate: 0.08,
    stepsPerTask: 4,
    humanRate: 0.18,
    confidence: 0.81,
  },
  "e461d7e8-7c09-4a73-ae85-5491601d87a8": {
    daily: 6,
    failRate: 0.15,
    stepsPerTask: 3,
    humanRate: 0.34,
    confidence: 0.72,
  },
  "fd572e22-4396-4d4d-b7b0-d42e43b72eec": {
    daily: 4,
    failRate: 0.05,
    stepsPerTask: 3,
    humanRate: 0.12,
    confidence: 0.86,
  },
};

interface Day {
  date: string;
  tasks: number;
  completed: number;
  failed: number;
  steps: number;
  humanNeeded: number;
  confidenceSum: number;
  tokens: number;
}

function noise(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function isoDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

function day(agentId: string, date: string, today: string): Day | null {
  const profile = profiles[agentId];
  if (!profile || date > today) return null;
  if (new Date(`${date}T00:00:00.000Z`).getUTCDay() === 0) return null;

  const r = (salt: string) => noise(`${agentId}:${date}:${salt}`);
  const tasks = Math.round(profile.daily * (0.4 + 1.2 * r("tasks")));
  if (tasks === 0) return null;

  const open = date === today ? Math.round(tasks * 0.3) : 0;
  const failed = Math.min(
    tasks - open,
    Math.round(tasks * profile.failRate * 2 * r("failed"))
  );
  const completed = tasks - open - failed;
  const steps = Math.round(
    tasks * profile.stepsPerTask * (0.8 + 0.4 * r("steps"))
  );
  const humanNeeded = Math.round(steps * profile.humanRate * 2 * r("human"));
  const confidence = Math.min(
    0.99,
    profile.confidence + (r("confidence") - 0.5) * 0.1
  );

  return {
    date,
    tasks,
    completed,
    failed,
    steps,
    humanNeeded,
    confidenceSum: confidence * steps,
    tokens: Math.round(steps * (700 + 400 * r("tokens"))),
  };
}

function days(agentId: string, from: string, to: string): Day[] {
  const today = isoDay(Date.now());
  const result: Day[] = [];
  for (
    let time = Date.parse(`${from}T00:00:00.000Z`);
    time <= Date.parse(`${to}T00:00:00.000Z`);
    time += DAY
  ) {
    const entry = day(agentId, isoDay(time), today);
    if (entry) result.push(entry);
  }
  return result;
}

function merge(series: Day[][]): Day[] {
  const byDate = new Map<string, Day>();
  for (const entry of series.flat()) {
    const current = byDate.get(entry.date);
    if (!current) {
      byDate.set(entry.date, { ...entry });
      continue;
    }
    current.tasks += entry.tasks;
    current.completed += entry.completed;
    current.failed += entry.failed;
    current.steps += entry.steps;
    current.humanNeeded += entry.humanNeeded;
    current.confidenceSum += entry.confidenceSum;
    current.tokens += entry.tokens;
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function total(entries: Day[]) {
  return entries.reduce(
    (sum, entry) => ({
      tasks: sum.tasks + entry.tasks,
      completed: sum.completed + entry.completed,
      failed: sum.failed + entry.failed,
      steps: sum.steps + entry.steps,
      humanNeeded: sum.humanNeeded + entry.humanNeeded,
      confidenceSum: sum.confidenceSum + entry.confidenceSum,
      tokens: sum.tokens + entry.tokens,
    }),
    {
      tasks: 0,
      completed: 0,
      failed: 0,
      steps: 0,
      humanNeeded: 0,
      confidenceSum: 0,
      tokens: 0,
    }
  );
}

const range = Joi.object({
  from: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .default(() => isoDay(Date.now() - 6 * DAY)),
  to: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .default(() => isoDay(Date.now())),
  agentId: Joi.string().guid().optional(),
})
  .custom((value, helpers) => {
    const length =
      (Date.parse(value.to) - Date.parse(value.from)) / DAY;
    if (Number.isNaN(length) || length < 0)
      return helpers.message({ custom: "from must not be after to" });
    if (length > 90)
      return helpers.message({ custom: "range must be at most 90 days" });
    return value;
  });

async function scope(req: express.Request, res: express.Response) {
  const teamId = req.session.projectId;
  const { from, to, agentId } = Joi.attempt(req.query, range);
  const agents = await Agent.findAll({
    where: { teamId },
    order: [["name", "ASC"]],
  });
  if (agentId && !agents.some((agent) => agent.id === agentId)) {
    res.status(404).end();
    return null;
  }
  const selected = agentId
    ? agents.filter((agent) => agent.id === agentId)
    : agents;
  return { from, to, agents, selected };
}

const router = express.Router();

router.use(requireTeam);

router.get("/summary", async (req, res) => {
  const found = await scope(req, res);
  if (!found) return;
  const { from, to, selected } = found;
  const sum = total(
    merge(selected.map((agent) => days(agent.id, from, to)))
  );

  res.status(200).json({
    from,
    to,
    tasks: sum.tasks,
    completed: sum.completed,
    failed: sum.failed,
    inProgress: sum.tasks - sum.completed - sum.failed,
    steps: sum.steps,
    humanNeeded: sum.humanNeeded,
  });
});

router.get("/tasks/daily", async (req, res) => {
  const found = await scope(req, res);
  if (!found) return;
  const { from, to, selected } = found;

  res.status(200).json(
    merge(selected.map((agent) => days(agent.id, from, to))).map((entry) => ({
      date: entry.date,
      completed: String(entry.completed),
      failed: String(entry.failed),
    }))
  );
});

router.get("/approvals/daily", async (req, res) => {
  const found = await scope(req, res);
  if (!found) return;
  const { from, to, selected } = found;

  res.status(200).json(
    merge(selected.map((agent) => days(agent.id, from, to))).map((entry) => ({
      date: entry.date,
      steps: entry.steps,
      humanNeeded: entry.humanNeeded,
    }))
  );
});

router.get("/agents", async (req, res) => {
  const found = await scope(req, res);
  if (!found) return;
  const { from, to, agents } = found;

  res.status(200).json(
    agents.map((agent) => {
      const sum = total(days(agent.id, from, to));
      return {
        agentId: agent.id,
        name: agent.name,
        icon: agent.icon,
        tasks: String(sum.tasks),
        completed: String(sum.completed),
        failed: String(sum.failed),
        steps: sum.steps,
        humanNeeded: sum.humanNeeded,
        avgConfidence: sum.steps
          ? Math.round((sum.confidenceSum / sum.steps) * 1000) / 1000
          : null,
        totalTokens: String(sum.tokens),
      };
    })
  );
});

export default router;
