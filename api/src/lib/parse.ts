export interface LLMResult {
  output: string;
  confidence: number;
}

export class LLMParseError extends Error {
  name = "LLMParseError";
}

export function parseLLMOutput(raw: string): LLMResult {
  const candidate = extractJsonObject(raw);
  if (!candidate)
    throw new LLMParseError("No complete JSON object in LLM output");

  let data: unknown;
  try {
    data = JSON.parse(removeTrailingCommas(candidate));
  } catch {
    throw new LLMParseError("LLM output is not valid JSON");
  }
  if (typeof data !== "object" || data === null) {
    throw new LLMParseError("LLM output is not a JSON object");
  }

  const { output, confidence } = data as Record<string, unknown>;
  if (typeof output !== "string" || output.trim() === "") {
    throw new LLMParseError("output must be a non-empty string");
  }

  const value =
    typeof confidence === "string" && confidence.trim() !== ""
      ? Number(confidence)
      : confidence;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    throw new LLMParseError("confidence must be a number between 0 and 1");
  }

  return { output, confidence: value };
}

function extractJsonObject(raw: string): string | null {
  const start = raw.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return raw.slice(start, i + 1);
  }
  return null;
}

function removeTrailingCommas(json: string): string {
  let result = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inString) {
      result += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    if (ch === ",") {
      const rest = json.slice(i + 1).trimStart();
      if (rest.startsWith("}") || rest.startsWith("]")) continue;
    }
    result += ch;
  }
  return result;
}
