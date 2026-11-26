import type { LLMReply } from "../lib/llm";
import LLMLog from "../models/LLMLog";

async function record({
  reply,
  agentId,
  taskId,
  stepId,
  durationMs,
}: {
  reply: LLMReply;
  agentId: string;
  taskId: string;
  stepId: string;
  durationMs: number;
}) {
  return LLMLog.create({
    provider: reply.provider,
    model: reply.model,
    inputTokens: reply.inputTokens,
    outputTokens: reply.outputTokens,
    totalTokens: reply.inputTokens + reply.outputTokens,
    cost: null,
    durationMs,
    agentId,
    taskId,
    stepId,
  });
}

export default { record };
