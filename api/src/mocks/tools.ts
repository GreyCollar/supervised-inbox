import Agent from "../models/Agent";
import Joi from "joi";
import catalog from "../data/tools.json";
import express, { type Request, type Response } from "express";
import requireTeam from "../lib/team";

type Scope = "TEAM" | "AGENT";

const enabled = new Set<string>();
const values = new Map<string, string>();

const scopeKey = (scope: Scope, owner: string, toolId: string) =>
  `${scope}:${owner}:${toolId}`;

const valueKey = (scope: Scope, owner: string, toolId: string, key: string) =>
  `${scope}:${owner}:${toolId}:${key}`;

function reset() {
  enabled.clear();
  values.clear();
}

function findTool(toolId: string) {
  return catalog.find((tool) => tool.id === toolId);
}

async function findAgent(req: Request, res: Response) {
  const { agentId } = Joi.attempt(
    { agentId: req.params.agentId },
    Joi.object({ agentId: Joi.string().guid().required() })
  );
  const agent = await Agent.findByPk(agentId);
  if (!agent || agent.teamId !== req.session.projectId) {
    res.status(404).end();
    return null;
  }
  return agent;
}

function resolveTool(req: Request, res: Response) {
  const tool = findTool(req.params.toolId);
  if (!tool) {
    res.status(404).end();
    return null;
  }
  return tool;
}

function resolveVariable(req: Request, res: Response) {
  const tool = resolveTool(req, res);
  if (!tool) return null;
  if (!tool.variables.some((variable) => variable.key === req.params.key)) {
    res.status(400).json({ message: `Unknown variable ${req.params.key}` });
    return null;
  }
  return tool;
}

function readValue(req: Request) {
  return Joi.attempt(
    req.body,
    Joi.object({ value: Joi.string().allow("").required() })
  ).value;
}

function effectiveTools(teamId: string, agentId: string) {
  return catalog
    .map((tool) => {
      const byAgent = enabled.has(scopeKey("AGENT", agentId, tool.id));
      const byTeam = enabled.has(scopeKey("TEAM", teamId, tool.id));
      if (!byAgent && !byTeam) return null;

      const variables = tool.variables.map((variable) => {
        const agentValue = values.get(
          valueKey("AGENT", agentId, tool.id, variable.key)
        );
        const teamValue = values.get(
          valueKey("TEAM", teamId, tool.id, variable.key)
        );
        const value = agentValue ?? teamValue ?? null;
        const source: Scope | null =
          agentValue !== undefined
            ? "AGENT"
            : teamValue !== undefined
            ? "TEAM"
            : null;
        return {
          key: variable.key,
          required: variable.required,
          secret: variable.secret,
          isSet: value !== null,
          value: variable.secret ? null : value,
          source,
        };
      });

      return {
        id: tool.id,
        name: tool.name,
        description: tool.description,
        icon: tool.icon,
        enabledBy: byTeam ? "TEAM" : "AGENT",
        variables,
        missingVariables: variables
          .filter((variable) => variable.required && !variable.isSet)
          .map((variable) => variable.key),
      };
    })
    .filter((tool) => tool !== null);
}

const tools = express.Router();
tools.use(requireTeam);

tools.get("/", (_req, res) => {
  res.status(200).json(catalog);
});

tools.put("/:toolId/team", (req, res) => {
  const tool = resolveTool(req, res);
  if (!tool) return;
  enabled.add(scopeKey("TEAM", req.session.projectId, tool.id));
  res.status(204).end();
});

tools.delete("/:toolId/team", (req, res) => {
  const tool = resolveTool(req, res);
  if (!tool) return;
  enabled.delete(scopeKey("TEAM", req.session.projectId, tool.id));
  res.status(204).end();
});

tools.put("/:toolId/variables/:key", (req, res) => {
  const tool = resolveVariable(req, res);
  if (!tool) return;
  const value = readValue(req);
  values.set(
    valueKey("TEAM", req.session.projectId, tool.id, req.params.key),
    value
  );
  res.status(204).end();
});

tools.delete("/:toolId/variables/:key", (req, res) => {
  const tool = resolveVariable(req, res);
  if (!tool) return;
  values.delete(
    valueKey("TEAM", req.session.projectId, tool.id, req.params.key)
  );
  res.status(204).end();
});

const agents = express.Router();
agents.use(requireTeam);

agents.get("/:agentId/tools", async (req, res) => {
  const agent = await findAgent(req, res);
  if (!agent) return;
  res.status(200).json(effectiveTools(agent.teamId, agent.id));
});

agents.put("/:agentId/tools/:toolId", async (req, res) => {
  const agent = await findAgent(req, res);
  if (!agent) return;
  const tool = resolveTool(req, res);
  if (!tool) return;
  enabled.add(scopeKey("AGENT", agent.id, tool.id));
  res.status(204).end();
});

agents.delete("/:agentId/tools/:toolId", async (req, res) => {
  const agent = await findAgent(req, res);
  if (!agent) return;
  const tool = resolveTool(req, res);
  if (!tool) return;
  enabled.delete(scopeKey("AGENT", agent.id, tool.id));
  res.status(204).end();
});

agents.put("/:agentId/tools/:toolId/variables/:key", async (req, res) => {
  const agent = await findAgent(req, res);
  if (!agent) return;
  const tool = resolveVariable(req, res);
  if (!tool) return;
  const value = readValue(req);
  values.set(valueKey("AGENT", agent.id, tool.id, req.params.key), value);
  res.status(204).end();
});

agents.delete("/:agentId/tools/:toolId/variables/:key", async (req, res) => {
  const agent = await findAgent(req, res);
  if (!agent) return;
  const tool = resolveVariable(req, res);
  if (!tool) return;
  values.delete(valueKey("AGENT", agent.id, tool.id, req.params.key));
  res.status(204).end();
});

export default { tools, agents, reset };
