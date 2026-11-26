import Agent from "../models/Agent";
import Joi from "joi";
import express from "express";
import requireTeam from "../lib/team";

const router = express.Router();

router.use(requireTeam);

router.get("/", async (req, res) => {
  const { projectId: teamId } = req.session;

  const agents = await Agent.findAll({
    where: { teamId },
    order: [["name", "ASC"]],
  });

  return res.status(200).json(agents);
});

router.get("/:agentId", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { agentId } = Joi.attempt(
    req.params,
    Joi.object({
      agentId: Joi.string()
        .guid({ version: ["uuidv4"] })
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

  return res.status(200).json(agent);
});

router.post("/", async (req, res) => {
  const { projectId: teamId } = req.session;
  const { name, description, icon } = Joi.attempt(
    req.body,
    Joi.object({
      name: Joi.string().trim().min(1).max(80).required(),
      description: Joi.string().max(1000).allow("").optional(),
      icon: Joi.string().optional(),
    })
  );

  const agent = await Agent.create({ name, description, icon, teamId });

  return res.status(201).json(agent);
});

export default router;
