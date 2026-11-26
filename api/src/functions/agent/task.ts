import config from "../../../config";
import events from "../../lib/events";
import llm, { LLMRateLimitError, LLMTimeoutError } from "../../lib/llm";
import llmLog from "../llmLog";
import { LLMParseError, parseLLMOutput, type LLMResult } from "../../lib/parse";
import clock from "../../lib/clock";
import Task from "../../models/Task";
import taskFn from "../task";

const pending = new Set<Promise<void>>();

function prompt({ task, action }: { task: Task; action: string }) {
  return [
    `Task: ${task.description}`,
    `Step: ${action}`,
    'Respond only with JSON: {"output": string, "confidence": number between 0 and 1}',
  ].join("\n");
}

function approvalQuestion({
  action,
  confidence,
  threshold,
}: {
  action: string;
  confidence: number;
  threshold: number;
}) {
  return `Confidence ${Math.round(confidence * 100)}% is below the ${Math.round(
    threshold * 100
  )}% threshold for "${action}". Approve or reject the proposed result.`;
}

function isRetryable(error: unknown): boolean {
  return (
    error instanceof LLMTimeoutError ||
    error instanceof LLMRateLimitError ||
    error instanceof LLMParseError
  );
}

function backoffDelay(attempt: number, error: unknown): number {
  const exponential = 250 * 2 ** (attempt - 1) + Math.random() * 100;
  return error instanceof LLMRateLimitError
    ? Math.max(error.retryAfterMs, exponential)
    : exponential;
}

function schedule(taskId: string): void {
  const run: Promise<void> = advance(taskId)
    .catch((error: unknown) =>
      console.error(`[agent] task ${taskId} crashed`, error)
    )
    .finally(() => pending.delete(run));
  pending.add(run);
}

async function whenIdle(): Promise<void> {
  while (pending.size > 0) await Promise.all([...pending]);
}

async function advance(taskId: string): Promise<void> {
  const task = await Task.findByPk(taskId);
  if (!task || task.status !== "IN_PROGRESS") return;

  const steps = await taskFn.listSteps({ taskId });

  if (steps.some((step) => step.status === "FAILED")) {
    await taskFn.update({ task, status: "FAILED" });
    return;
  }
  if (steps.some((step) => step.status !== "COMPLETED")) return;

  const next = task.inheritedSteps[steps.length];
  if (!next) {
    await taskFn.update({
      task,
      status: "COMPLETED",
      result: steps.at(-1)?.result ?? null,
    });
    return;
  }

  await runStep({ task, position: steps.length, action: next.action });
  await advance(taskId);
}

async function runStep({
  task,
  position,
  action,
}: {
  task: Task;
  position: number;
  action: string;
}) {
  const step = await taskFn.addStep({ taskId: task.id, position, action });

  const { maxAttempts } = config.agent;
  let result: LLMResult | null = null;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts && !result; attempt += 1) {
    if (attempt > 1) await taskFn.updateStep({ step, attempts: attempt });

    try {
      const startedAt = Date.now();
      const reply = await llm.complete(prompt({ task, action }));
      await llmLog.record({
        reply,
        agentId: task.agentId,
        taskId: task.id,
        stepId: step.id,
        durationMs: Date.now() - startedAt,
      });
      result = parseLLMOutput(reply.text);
    } catch (error) {
      lastError = error;
      if (!isRetryable(error)) break;
      if (attempt < maxAttempts)
        await clock.sleep(backoffDelay(attempt, error));
    }
  }

  if (!result) {
    await taskFn.updateStep({
      step,
      status: "FAILED",
      error: lastError instanceof Error ? lastError.message : String(lastError),
    });
    return;
  }

  const threshold = config.agent.confidenceThreshold;

  if (result.confidence < threshold) {
    await taskFn.updateStep({
      step,
      status: "WAITING_FOR_APPROVAL",
      result: result.output,
      confidence: result.confidence,
      parameters: {
        question: approvalQuestion({
          action,
          confidence: result.confidence,
          threshold,
        }),
      },
    });
    events.publish("APPROVAL_REQUESTED", { taskId: task.id, stepId: step.id });
    return;
  }

  await taskFn.updateStep({
    step,
    status: "COMPLETED",
    result: result.output,
    confidence: result.confidence,
  });
}

export default { schedule, whenIdle };
