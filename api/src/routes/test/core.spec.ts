import {
  AVA,
  LEIA,
  OTHER_TEAM_ID,
  approvals,
  approve,
  asTeam,
  getTask,
  reply,
  runTask,
  setup,
  teardown,
  whenIdle,
} from "./helpers";

describe("Core flow", () => {
  afterAll(teardown);

  it("runs a task to completion when the agent is confident", async () => {
    const h = await setup([reply("ok", 0.95)]);
    const task = await runTask(h, ["A", "B"]);

    expect(task.status).toBe("COMPLETED");
    expect(task.steps.map((step) => step.status)).toEqual([
      "COMPLETED",
      "COMPLETED",
    ]);
    expect(task.result).toBe("ok");
  });

  it("asks for approval when confidence is below the threshold", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A", "B"]);

    expect(task.status).toBe("IN_PROGRESS");
    expect(task.steps.map((step) => step.status)).toEqual([
      "WAITING_FOR_APPROVAL",
    ]);

    const waiting = await approvals(h);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({
      taskId: task.id,
      stepId: task.steps[0].id,
      result: "unsure",
      confidence: 0.4,
    });
    expect(waiting[0].question).toMatch(/40%/);
  });

  it("marks a waiting task as AWAITING in the task list", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A"]);

    const list = await h.http.get("/tasks").expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({
        id: task.id,
        status: "IN_PROGRESS",
        effectiveStatus: "AWAITING",
      }),
    ]);
  });

  it("continues the task after an approval", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const task = await runTask(h, ["A", "B"]);

    const res = await approve(h, task.id, task.steps[0].id, {
      decision: "APPROVED",
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "COMPLETED", decidedBy: "1001" });

    await whenIdle();
    const after = await getTask(h, task.id);
    expect(after.status).toBe("COMPLETED");
    expect(after.steps.map((step) => step.result)).toEqual(["unsure", "sure"]);
  });

  it("fails the task when a step is rejected", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const task = await runTask(h, ["A", "B"]);

    await approve(h, task.id, task.steps[0].id, {
      decision: "REJECTED",
      comment: "Wrong address",
    }).expect(200);
    await whenIdle();

    const after = await getTask(h, task.id);
    expect(after.status).toBe("FAILED");
    expect(after.steps).toEqual([
      expect.objectContaining({ status: "FAILED", comment: "Wrong address" }),
    ]);
    expect(h.llm.calls).toHaveLength(1);
  });

  it("validates the approval body", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A"]);

    expect(
      (await approve(h, task.id, task.steps[0].id, { decision: "MAYBE" }))
        .status
    ).toBe(400);
    expect((await approve(h, task.id, task.steps[0].id, {})).status).toBe(400);
  });

  it("only shows the team's own tasks and approvals", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    await runTask(h, ["A"], { agentId: AVA });

    asTeam(OTHER_TEAM_ID);
    expect((await h.http.get("/tasks")).body).toEqual([]);
    expect(await approvals(h)).toEqual([]);

    const own = await runTask(h, ["A"], { agentId: LEIA });
    expect((await approvals(h)).map((approval) => approval.taskId)).toEqual([
      own.id,
    ]);
  });

  it("refuses to create a task for another team's agent", async () => {
    const h = await setup([reply("ok", 0.9)]);
    asTeam(OTHER_TEAM_ID);

    const res = await h.http
      .post("/tasks")
      .send({ agentId: AVA, description: "x", steps: ["A"] });
    expect(res.status).toBe(401);
  });
});
