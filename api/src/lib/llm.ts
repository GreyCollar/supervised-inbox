import config from "../../config";
import { mulberry32 } from "./random";

export interface LLMReply {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LLM {
  complete(prompt: string): Promise<LLMReply>;
}

export class LLMTimeoutError extends Error {
  name = "LLMTimeoutError";

  constructor() {
    super("LLM request timed out");
  }
}

export class LLMRateLimitError extends Error {
  name = "LLMRateLimitError";

  constructor(readonly retryAfterMs: number) {
    super(`LLM rate limited, retry after ${retryAfterMs}ms`);
  }
}

export type Scripted =
  | {
      text: string;
      provider?: string;
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
    }
  | { error: "timeout" }
  | { error: "rate_limit"; retryAfterMs: number };

export interface ScriptedLLM extends LLM {
  calls: string[];
}

export function scriptedLLM(responses: Scripted[]): ScriptedLLM {
  const calls: string[] = [];
  return {
    calls,
    async complete(prompt) {
      const next = responses[Math.min(calls.length, responses.length - 1)];
      calls.push(prompt);
      if (!next) throw new Error("scriptedLLM has no responses");
      if ("text" in next)
        return {
          provider: "mock",
          model: "mock-small",
          inputTokens: 1000,
          outputTokens: 100,
          ...next,
        };
      if (next.error === "timeout") throw new LLMTimeoutError();
      throw new LLMRateLimitError(next.retryAfterMs);
    },
  };
}

const CANNED: Record<string, string[]> = {
  "Verify customer address": [
    "Address verified: 14 Kordon Blvd, Apt 3, Izmir 35220.",
    "Address partially matches records: building number is 41 in the CRM, 14 in the request.",
  ],
  "Check fiber availability": [
    "Fiber available, up to 1000 Mbps. Installation lead time is 3 business days.",
    "No fiber record for this address. Nearest cabinet is 1.2 km away; VDSL up to 35 Mbps is likely.",
  ],
  "Recommend a plan": [
    "Recommend Fiber 200 at 449 TL/month with a 12-month commitment.",
    "Recommend VDSL 35 at 329 TL/month; upgrade path to fiber once the area is covered.",
  ],
  "Draft subscription contract": [
    "Contract draft ready: 12 months, 449 TL/month, free installation, modem on loan.",
  ],
  "Look up order": [
    "Order found: 2x router, delivered 2026-11-02, paid 2,340 TL.",
  ],
  "Check refund policy": [
    "Within the 14-day window; unopened items are fully refundable.",
    "Policy allows refunds within 14 days; shipping fee is non-refundable.",
  ],
  "Calculate refund amount": [
    "Refund 2,200 TL (2,340 TL minus 140 TL shipping).",
    "Full refund of 2,340 TL, including the shipping fee.",
  ],
  "Write reply to customer": [
    "Hello, your refund has been approved and will reach your card within 5 business days.",
    "Hello, thanks for reaching out. I have reviewed your request and summarised the next steps below.",
  ],
  "Find existing appointment": [
    "Appointment found: Tue 10:00-12:00, technician Kerem A.",
  ],
  "Find available slots": [
    "Available: Thu 09:00-11:00, Thu 14:00-16:00, Sat 10:00-12:00.",
    "Only Saturday 10:00-12:00 is available this week; weekend visits carry a 150 TL fee.",
  ],
  "Confirm new slot with customer": [
    "Customer confirmed Thu 14:00-16:00 by SMS.",
  ],
  "Fetch latest invoice": [
    "Invoice 2026-11: 538 TL, up from 449 TL last month.",
  ],
  "Explain charges": [
    "The 89 TL increase comes from the roaming package activated on 12 Nov.",
    "The increase is likely a one-off installation fee.",
  ],
  "Run line test": [
    "Line test: downstream 18 Mbps, SNR margin 4 dB, 2 disconnects in 24h.",
  ],
  "Interpret line test results": [
    "Low SNR margin suggests in-home wiring noise; recommend replacing the splitter.",
    "Results point to a cabinet-side fault; open a field ticket.",
  ],
};

const FAILURES = [
  "timeout",
  "rate_limit",
  "fenced",
  "prose",
  "trailing_comma",
  "string_confidence",
  "truncated",
] as const;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface MockLLMOptions {
  seed?: number;
  failureRate?: number;
  latencyMs?: [number, number];
}

export function mockLLM({
  seed = 42,
  failureRate = 0.2,
  latencyMs = [200, 900],
}: MockLLMOptions = {}): LLM {
  const rand = mulberry32(seed);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(rand() * items.length)];

  return {
    async complete(prompt) {
      await wait(latencyMs[0] + rand() * (latencyMs[1] - latencyMs[0]));
      const action =
        /^Step: (.+)$/m.exec(prompt)?.[1]?.trim() ?? "Unknown step";
      const output = pick(CANNED[action] ?? [`Done: ${action}.`]);
      const confidence = Math.round((0.35 + rand() * 0.65) * 100) / 100;
      const json = JSON.stringify({ output, confidence });
      const model = /^(Write|Draft|Explain)/.test(action)
        ? "mock-large"
        : "mock-small";
      const reply = (text: string): LLMReply => ({
        text,
        provider: "mock",
        model,
        inputTokens: Math.ceil(prompt.length / 4),
        outputTokens: Math.ceil(text.length / 4),
      });

      if (rand() >= failureRate) return reply(json);

      switch (pick(FAILURES)) {
        case "timeout":
          throw new LLMTimeoutError();
        case "rate_limit":
          throw new LLMRateLimitError(500 + Math.floor(rand() * 1500));
        case "fenced":
          return reply("```json\n" + json + "\n```");
        case "prose":
          return reply(
            `Sure! Here is the result:\n${json}\nLet me know if you need anything else.`
          );
        case "trailing_comma":
          return reply(json.replace(/}$/, ",}"));
        case "string_confidence":
          return reply(
            JSON.stringify({ output, confidence: String(confidence) })
          );
        case "truncated":
          return reply(json.slice(0, Math.floor(json.length * 0.6)));
      }
    },
  };
}

let current: LLM | null = null;

const llm = {
  async complete(prompt: string): Promise<LLMReply> {
    if (!current)
      current = mockLLM({
        seed: config.inbox.llmSeed,
        failureRate: config.inbox.llmFailureRate,
      });
    return current.complete(prompt);
  },
  use(next: LLM | null): void {
    current = next;
  },
};

export default llm;
