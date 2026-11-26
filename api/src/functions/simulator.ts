import Agent from "../models/Agent";
import agentFn from "./agent";
import taskFn from "./task";

const TEMPLATES = [
  {
    description: "Set up home internet",
    steps: [
      "Verify customer address",
      "Check fiber availability",
      "Recommend a plan",
      "Draft subscription contract",
    ],
  },
  {
    description: "Handle refund request",
    steps: [
      "Look up order",
      "Check refund policy",
      "Calculate refund amount",
      "Write reply to customer",
    ],
  },
  {
    description: "Reschedule technician visit",
    steps: [
      "Find existing appointment",
      "Find available slots",
      "Confirm new slot with customer",
    ],
  },
  {
    description: "Answer billing question",
    steps: [
      "Fetch latest invoice",
      "Explain charges",
      "Write reply to customer",
    ],
  },
  {
    description: "Diagnose slow connection",
    steps: [
      "Run line test",
      "Interpret line test results",
      "Write reply to customer",
    ],
  },
];

async function createOne({
  teamId,
  counter,
}: {
  teamId: string;
  counter: number;
}) {
  const agents = await Agent.findAll({
    where: { teamId },
    order: [["name", "ASC"]],
  });
  if (!agents.length) return;

  const template = TEMPLATES[counter % TEMPLATES.length];
  const agent = agents[counter % agents.length];
  const task = await taskFn.create({
    agentId: agent.id,
    description: `${template.description} #${counter}`,
    steps: template.steps,
  });
  agentFn.task.schedule(task.id);
}

function start({
  teamId,
  everyMs,
}: {
  teamId: string;
  everyMs: number;
}): () => void {
  let counter = 1000;
  const timer = setInterval(() => {
    counter += 1;
    createOne({ teamId, counter }).catch((error: unknown) =>
      console.error("[simulator]", error)
    );
  }, everyMs);

  return () => clearInterval(timer);
}

export default { start };
