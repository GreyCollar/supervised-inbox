import { LLMParseError, parseLLMOutput } from "../parse";

const json = JSON.stringify({ output: "Refund 2,200 TL", confidence: 0.82 });
const expected = { output: "Refund 2,200 TL", confidence: 0.82 };

describe("Parsing LLM output", () => {
  it("parses clean JSON", () => {
    expect(parseLLMOutput(json)).toEqual(expected);
  });

  it("parses JSON wrapped in a markdown code fence", () => {
    expect(parseLLMOutput("```json\n" + json + "\n```")).toEqual(expected);
  });

  it("parses JSON surrounded by prose", () => {
    expect(
      parseLLMOutput(`Sure! Here is the result:\n${json}\nAnything else?`)
    ).toEqual(expected);
  });

  it("tolerates a trailing comma", () => {
    expect(parseLLMOutput(json.replace(/}$/, ",}"))).toEqual(expected);
  });

  it("accepts confidence as a numeric string", () => {
    expect(
      parseLLMOutput('{"output": "Refund 2,200 TL", "confidence": "0.82"}')
    ).toEqual(expected);
  });

  it("keeps braces and commas that are part of the output text", () => {
    const tricky = JSON.stringify({
      output: "Use {name}, then {date},}",
      confidence: 0.9,
    });
    expect(parseLLMOutput(tricky)).toEqual({
      output: "Use {name}, then {date},}",
      confidence: 0.9,
    });
  });

  it.each([
    ["truncated JSON", '{"output": "Refund 2,2'],
    ["no JSON at all", "I could not complete this step."],
    ["missing output", '{"confidence": 0.9}'],
    ["non-string output", '{"output": 42, "confidence": 0.9}'],
    ["missing confidence", '{"output": "x"}'],
    ["confidence above 1", '{"output": "x", "confidence": 1.4}'],
    ["negative confidence", '{"output": "x", "confidence": -0.1}'],
    ["non-numeric confidence", '{"output": "x", "confidence": "high"}'],
  ])("throws LLMParseError for %s", (_label, raw) => {
    expect(() => parseLLMOutput(raw)).toThrow(LLMParseError);
  });
});
