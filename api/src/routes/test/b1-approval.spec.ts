import {
  OTHER_TEAM_ID,
  TEAM_ID,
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
import Task from "../../models/Task";
import events from "../../lib/events";

describe("B1 - approval rules", () => {
  afterAll(teardown);

  it("refuses a second decision on the same step with 409", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const task = await runTask(h, ["A", "B"]);
    const [step] = task.steps;

    await approve(h, task.id, step.id, {
      decision: "REJECTED",
      comment: "Wrong address",
    }).expect(200);
    await whenIdle();

    const second = await approve(h, task.id, step.id, { decision: "APPROVED" });
    expect(second.status).toBe(409);
    await whenIdle();

    const after = await getTask(h, task.id);
    expect(after.status).toBe("FAILED");
    expect(after.steps).toEqual([
      expect.objectContaining({ status: "FAILED", comment: "Wrong address" }),
    ]);
    expect(events.ofType("APPROVAL_RESOLVED")).toHaveLength(1);
    expect(h.llm.calls).toHaveLength(1);
  });

  it("refuses to decide on a task that is no longer in progress", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A"]);

    await Task.update(
      { status: "FAILED", comment: "Cancelled by operator" },
      { where: { id: task.id } }
    );

    const res = await approve(h, task.id, task.steps[0].id, {
      decision: "APPROVED",
    });
    expect(res.status).toBe(409);

    const after = await getTask(h, task.id);
    expect(after.steps[0].status).toBe("WAITING_FOR_APPROVAL");
    expect(events.ofType("APPROVAL_RESOLVED")).toHaveLength(0);
  });

  it("requires a comment when rejecting", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A"]);
    const [step] = task.steps;

    expect(
      (await approve(h, task.id, step.id, { decision: "REJECTED" })).status
    ).toBe(400);
    expect(
      (
        await approve(h, task.id, step.id, {
          decision: "REJECTED",
          comment: "   ",
        })
      ).status
    ).toBe(400);
    expect(await approvals(h)).toHaveLength(1);
  });

  it("answers 404 when the step does not belong to the task", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const first = await runTask(h, ["A"]);
    const second = await runTask(h, ["A"]);

    const res = await approve(h, first.id, second.steps[0].id, {
      decision: "APPROVED",
    });
    expect(res.status).toBe(404);
    expect(await approvals(h)).toHaveLength(2);
  });

  it("does not let another team decide", async () => {
    const h = await setup([reply("unsure", 0.4)]);
    const task = await runTask(h, ["A"]);

    asTeam(OTHER_TEAM_ID);
    const res = await approve(h, task.id, task.steps[0].id, {
      decision: "APPROVED",
    });
    expect([401, 403, 404]).toContain(res.status);

    asTeam(TEAM_ID);
    expect((await getTask(h, task.id)).steps[0].status).toBe(
      "WAITING_FOR_APPROVAL"
    );
  });
});
