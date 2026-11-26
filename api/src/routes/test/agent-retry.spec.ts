import { reply, runTask, setup, teardown } from "./helpers";
import config from "../../../config";

describe("Agent - retrying the LLM", () => {
  afterAll(teardown);

  it("retries after a timeout", async () => {
    const h = await setup([{ error: "timeout" }, reply("ok", 0.9)]);
    const task = await runTask(h, ["A"]);

    expect(task.status).toBe("COMPLETED");
    expect(task.steps[0]).toMatchObject({
      status: "COMPLETED",
      result: "ok",
      attempts: 2,
    });
    expect(h.llm.calls).toHaveLength(2);
  });

  it("retries when the output cannot be parsed", async () => {
    const h = await setup([{ text: '{"output": "half' }, reply("ok", 0.9)]);
    const task = await runTask(h, ["A"]);

    expect(task.steps[0]).toMatchObject({
      status: "COMPLETED",
      result: "ok",
      attempts: 2,
    });
  });

  it("waits at least retryAfterMs after a rate limit", async () => {
    const h = await setup([
      { error: "rate_limit", retryAfterMs: 1500 },
      reply("ok", 0.9),
    ]);
    const task = await runTask(h, ["A"]);

    expect(task.steps[0].status).toBe("COMPLETED");
    expect(h.sleeps.some((ms) => ms >= 1500)).toBe(true);
  });

  it("backs off between attempts", async () => {
    const h = await setup([
      { error: "timeout" },
      { error: "timeout" },
      reply("ok", 0.9),
    ]);
    const task = await runTask(h, ["A"]);

    expect(task.steps[0]).toMatchObject({ status: "COMPLETED", attempts: 3 });
    expect(h.sleeps).toHaveLength(2);
    expect(h.sleeps[1]).toBeGreaterThan(h.sleeps[0]);
  });

  it("fails the step and the task after maxAttempts", async () => {
    const h = await setup([{ error: "timeout" }]);
    const task = await runTask(h, ["A", "B"]);

    expect(task.status).toBe("FAILED");
    expect(task.steps).toEqual([
      expect.objectContaining({ status: "FAILED", attempts: 3 }),
    ]);
    expect(task.steps[0].error).toMatch(/timed out/i);
    expect(h.llm.calls).toHaveLength(3);
  });

  it("respects a configured maxAttempts", async () => {
    const h = await setup([{ error: "timeout" }]);
    config.agent.maxAttempts = 5;
    await runTask(h, ["A"]);

    expect(h.llm.calls).toHaveLength(5);
  });
});
