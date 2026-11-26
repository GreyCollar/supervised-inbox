import Agent from "../../models/Agent";
import { NotFoundError } from "@canmingir/link-express/error";
import Step from "../../models/Step";
import Task from "../../models/Task";
import agentTask from "./task";
import events from "../../lib/events";
import taskFn from "../task";

export type Decision = "APPROVED" | "REJECTED";

async function waitingApprovals({ teamId }: { teamId: string }) {
  const steps = await Step.findAll({
    where: { status: "WAITING_FOR_APPROVAL" },
    include: [
      {
        model: Task,
        attributes: ["id", "description", "agentId"],
        required: true,
        include: [
          {
            model: Agent,
            attributes: ["id", "name", "icon"],
            where: { teamId },
            required: true,
          },
        ],
      },
    ],
    order: [["createdAt", "ASC"]],
  });

  return steps.map((step) => ({
    taskId: step.taskId,
    stepId: step.id,
    action: step.action,
    question: step.parameters.question ?? null,
    result: step.result,
    confidence: step.confidence,
    createdAt: step.createdAt,
    task: { id: step.task?.id, description: step.task?.description },
    agent: {
      id: step.task?.Agent?.id,
      name: step.task?.Agent?.name,
      icon: step.task?.Agent?.icon,
    },
  }));
}

async function approve({
  stepId,
  decision,
  comment,
  decidedBy,
}: {
  taskId: string;
  stepId: string;
  decision: Decision;
  comment?: string;
  decidedBy: string;
}) {
  const step = await Step.findByPk(stepId);

  if (!step) {
    throw new NotFoundError();
  }

  await taskFn.updateStep({
    step,
    status: decision === "APPROVED" ? "COMPLETED" : "FAILED",
    comment: comment ?? null,
    decidedBy,
  });

  events.publish("APPROVAL_RESOLVED", {
    taskId: step.taskId,
    stepId: step.id,
    decision,
  });
  agentTask.schedule(step.taskId);

  return step;
}

export { approve, waitingApprovals };
