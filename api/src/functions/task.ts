import { Op } from "sequelize";
import Agent from "../models/Agent";
import Step, { type StepParameters, type StepStatus } from "../models/Step";
import Task, { type TaskStatus } from "../models/Task";
import events from "../lib/events";

async function create({
  agentId,
  description,
  steps,
}: {
  agentId: string;
  description: string;
  steps: string[];
}) {
  const task = await Task.create({
    agentId,
    description,
    inheritedSteps: steps.map((action) => ({ action })),
  });

  events.publish("TASK_UPDATED", task.toJSON());

  return task;
}

async function get({ taskId }: { taskId: string }) {
  return Task.findByPk(taskId, {
    include: [{ model: Agent, attributes: ["id", "name", "teamId"] }],
  });
}

async function list({
  teamId,
  agentId,
  status,
}: {
  teamId: string;
  agentId?: string;
  status?: TaskStatus;
}) {
  const tasks = await Task.findAll({
    where: {
      ...(agentId && { agentId }),
      ...(status && { status }),
    },
    include: [
      {
        model: Agent,
        attributes: ["id", "name", "icon"],
        where: { teamId },
        required: true,
      },
    ],
    order: [["createdAt", "DESC"]],
  });

  const taskIds = tasks.map((task) => task.id);
  const waiting = taskIds.length
    ? await Step.findAll({
        where: { status: "WAITING_FOR_APPROVAL", taskId: { [Op.in]: taskIds } },
        attributes: ["taskId"],
      })
    : [];
  const awaiting = new Set(waiting.map((step) => step.taskId));

  return tasks.map((task) => ({
    ...task.toJSON(),
    effectiveStatus:
      task.status === "IN_PROGRESS" && awaiting.has(task.id)
        ? "AWAITING"
        : task.status,
  }));
}

async function update({
  task,
  status,
  result,
}: {
  task: Task;
  status: TaskStatus;
  result?: string | null;
}) {
  if (task.status === status) return task;

  await task.update({ status, ...(result !== undefined && { result }) });
  events.publish("TASK_UPDATED", task.toJSON());

  return task;
}

async function listSteps({ taskId }: { taskId: string }) {
  return Step.findAll({ where: { taskId }, order: [["position", "ASC"]] });
}

async function addStep({
  taskId,
  position,
  action,
}: {
  taskId: string;
  position: number;
  action: string;
}) {
  const step = await Step.create({
    taskId,
    position,
    action,
    status: "IN_PROGRESS",
    attempts: 1,
  });
  events.publish("STEP_UPDATED", step.toJSON());

  return step;
}

async function updateStep({
  step,
  ...patch
}: {
  step: Step;
  status?: StepStatus;
  result?: string | null;
  confidence?: number | null;
  attempts?: number;
  error?: string | null;
  comment?: string | null;
  decidedBy?: string | null;
  parameters?: StepParameters;
}) {
  await step.update(patch);
  events.publish("STEP_UPDATED", step.toJSON());

  return step;
}

export default { create, get, list, update, listSteps, addStep, updateStep };
