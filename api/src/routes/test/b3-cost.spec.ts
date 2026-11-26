import {
  type Harness,
  fakeDate,
  OTHER_TEAM_ID,
  asTeam,
  reply,
  runTask,
  setup,
  teardown,
} from "./helpers";
import type { Scripted } from "../../lib/llm";

const call = (
  model: string,
  inputTokens: number,
  outputTokens: number,
  confidence = 0.9
): Scripted => ({
  ...reply("ok", confidence),
  provider: "mock",
  model,
  inputTokens,
  outputTokens,
});

function setPrice(
  h: Harness,
  model: string,
  inputPricePerMillion: number,
  outputPricePerMillion: number
) {
  return h.http
    .post("/model-pricings")
    .send({
      provider: "mock",
      model,
      inputPricePerMillion,
      outputPricePerMillion,
    });
}

function cost(h: Harness, taskId: string) {
  return h.http.get(`/tasks/${taskId}/cost`);
}

describe("B3 - cost of a task", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(teardown);

  it("adds up calls, tokens and cost", async () => {
    const h = await setup([
      call("mock-small", 1000, 200),
      call("mock-small", 3000, 500),
    ]);
    await setPrice(h, "mock-small", 2, 8);
    const task = await runTask(h, ["A", "B"]);

    const res = await cost(h, task.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      calls: 2,
      inputTokens: 4000,
      outputTokens: 700,
      unpricedCalls: 0,
    });
    expect(res.body.cost).toBeCloseTo(0.0136, 10);
  });

  it("breaks the cost down by step", async () => {
    const h = await setup([
      call("mock-small", 1000, 200),
      call("mock-small", 3000, 500),
    ]);
    await setPrice(h, "mock-small", 2, 8);
    const task = await runTask(h, ["A", "B"]);
    const [a, b] = task.steps;

    const res = await cost(h, task.id);
    expect(res.status).toBe(200);
    expect(res.body.steps).toEqual([
      {
        stepId: a.id,
        action: "A",
        calls: 1,
        inputTokens: 1000,
        outputTokens: 200,
        cost: expect.closeTo(0.0036, 10),
        unpricedCalls: 0,
      },
      {
        stepId: b.id,
        action: "B",
        calls: 1,
        inputTokens: 3000,
        outputTokens: 500,
        cost: expect.closeTo(0.01, 10),
        unpricedCalls: 0,
      },
    ]);
  });

  it("keeps the cost of past calls when a price changes", async () => {
    fakeDate();
    jest.setSystemTime(new Date("2026-11-20T09:00:00.000Z"));
    const h = await setup([call("mock-small", 1000, 200)]);

    await setPrice(h, "mock-small", 2, 8);
    const before = await runTask(h, ["A"]);

    jest.setSystemTime(new Date("2026-11-20T10:00:00.000Z"));
    expect([200, 201]).toContain(
      (await setPrice(h, "mock-small", 4, 16)).status
    );
    const after = await runTask(h, ["A"]);

    expect((await cost(h, before.id)).body.cost).toBeCloseTo(0.0036, 10);
    expect((await cost(h, after.id)).body.cost).toBeCloseTo(0.0072, 10);

    const pricings = await h.http.get("/model-pricings");
    const current = pricings.body.filter(
      (pricing: { model: string }) => pricing.model === "mock-small"
    );
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({
      inputPricePerMillion: 4,
      outputPricePerMillion: 16,
    });
  });

  it("does not treat calls to an unpriced model as free", async () => {
    const h = await setup([
      call("mock-small", 1000, 200),
      call("mock-large", 5000, 1000),
    ]);
    await setPrice(h, "mock-small", 2, 8);
    const task = await runTask(h, ["A", "B"]);

    const res = await cost(h, task.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      calls: 2,
      inputTokens: 6000,
      outputTokens: 1200,
      unpricedCalls: 1,
    });
    expect(res.body.cost).toBeCloseTo(0.0036, 10);
    expect(res.body.steps[1]).toMatchObject({
      calls: 1,
      unpricedCalls: 1,
      cost: 0,
    });
  });

  it("only shows the cost of the team's own tasks", async () => {
    const h = await setup([call("mock-small", 1000, 200)]);
    const task = await runTask(h, ["A"]);

    expect((await cost(h, "6f1d7a52-2b1e-4c8e-9a51-1b7f6f0c1a01")).status).toBe(
      404
    );

    asTeam(OTHER_TEAM_ID);
    expect([401, 403, 404]).toContain((await cost(h, task.id)).status);
  });
});
