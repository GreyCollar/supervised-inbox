import Agent from "../models/Agent";
import Joi from "joi";
import Task from "../models/Task";
import agentFn from "../functions/agent";
import express from "express";
import requireTeam from "../lib/team";
import task from "../functions/task";

const router = express.Router();

router.use(requireTeam);

const uuid = Joi.string().guid({ version: ["uuidv4"] });

async function teamTask({
  taskId,
  teamId,
}: {
  taskId: string;
  teamId: string;
}) {
  const instance = await Task.findOne({
    where: { id: taskId },
    include: [
      { model: Agent, attributes: ["id", "name", "teamId"], required: true },
    ],
  });

  if (!instance) return { status: 404 as const };
  if (instance.Agent?.teamId !== teamId) return { status: 401 as const };

  return { status: 200 as const, task: instance };
}

router.post("/", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { agentId, description, steps } = Joi.attempt(
    req.body,
    Joi.object({
      agentId: uuid.required(),
      description: Joi.string().trim().min(1).max(200).required(),
      steps: Joi.array()
        .items(Joi.string().trim().min(1).max(200))
        .min(1)
        .max(10)
        .required(),
    })
  );

  const agent = await Agent.findByPk(agentId);

  if (!agent) {
    return res.status(404).end();
  }

  if (agent.teamId !== teamId) {
    return res.status(401).end();
  }

  const created = await task.create({ agentId, description, steps });
  agentFn.task.schedule(created.id);

  return res.status(200).json(created);
});

router.get("/", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { agentId, status } = Joi.attempt(
    req.query,
    Joi.object({
      agentId: uuid.optional(),
      status: Joi.string()
        .valid("IN_PROGRESS", "COMPLETED", "FAILED")
        .optional(),
    })
  );

  return res.status(200).json(await task.list({ teamId, agentId, status }));
});

router.get("/:taskId", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { taskId } = Joi.attempt(
    req.params,
    Joi.object({ taskId: uuid.required() })
  );

  const found = await teamTask({ taskId, teamId });

  if (found.status !== 200) {
    return res.status(found.status).end();
  }

  return res.status(200).json(found.task);
});

router.get("/:taskId/steps", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { taskId } = Joi.attempt(
    req.params,
    Joi.object({ taskId: uuid.required() })
  );

  const found = await teamTask({ taskId, teamId });

  if (found.status !== 200) {
    return res.status(found.status).end();
  }

  return res.status(200).json(await task.listSteps({ taskId }));
});

router.post("/:taskId/steps/:stepId/approval", async (req, res) => {
  const { userId } = req.session;
  const { taskId, stepId } = Joi.attempt(
    req.params,
    Joi.object({ taskId: uuid.required(), stepId: uuid.required() })
  );
  const { decision, comment } = Joi.attempt(
    req.body,
    Joi.object({
      decision: Joi.string().valid("APPROVED", "REJECTED").required(),
      comment: Joi.string().max(1000).allow("").optional(),
    })
  );

  const step = await agentFn.approve({
    taskId,
    stepId,
    decision,
    comment,
    decidedBy: userId,
  });

  return res.status(200).json(step);
});

export default router;
