import {
  type Harness,
  fakeDate,
  type TaskJson,
  approvals,
  approve,
  getTask,
  reply,
  runTask,
  setup,
  teardown,
  whenIdle,
} from "./helpers";
import config from "../../../config";
import platform from "@canmingir/link-express";

const lead = "lead@example.com";

async function waitingTask(h: Harness) {
  const task = await runTask(h, ["A", "B"]);
  return { task, step: task.steps[0] };
}

function sendLink(h: Harness, task: TaskJson, stepId: string, to = lead) {
  return h.http
    .post(`/tasks/${task.id}/steps/${stepId}/approval/email`)
    .send({ to });
}

function lastLinks(h: Harness) {
  const mail = h.outbox.at(-1);
  if (!mail) throw new Error("no email was sent");
  const approveUrl = mail.text.match(/Approve:\s*(\S+)/)?.[1];
  const rejectUrl = mail.text.match(/Reject:\s*(\S+)/)?.[1];
  if (!approveUrl || !rejectUrl)
    throw new Error(`email has no Approve/Reject links:\n${mail.text}`);
  return { mail, approve: new URL(approveUrl), reject: new URL(rejectUrl) };
}

function open(h: Harness, link: URL) {
  return h.http.get(link.pathname + link.search);
}

function submit(h: Harness, link: URL) {
  return h.http
    .post(link.pathname + link.search)
    .type("form")
    .send(Object.fromEntries(link.searchParams));
}

describe("B2 - approving a step from an email link", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(teardown);

  it("emails approve and reject links for a waiting step", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);

    const res = await sendLink(h, task, step.id);
    expect(res.status).toBe(202);

    const { mail, approve: approveLink, reject } = lastLinks(h);
    expect(h.outbox).toHaveLength(1);
    expect(mail.to).toBe(lead);
    expect(mail.text).toContain(String(step.parameters.question));
    expect(approveLink.href.startsWith(config.inbox.publicUrl)).toBe(true);
    expect(reject.href.startsWith(config.inbox.publicUrl)).toBe(true);
    expect(approveLink.searchParams.get("token")).toMatch(/\S{20,}/);
  });

  it("shows a confirmation page when the link is opened, without deciding", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);

    const res = await open(h, lastLinks(h).approve);
    expect(res.status).toBe(200);
    expect(res.type).toMatch(/html/);
    expect(res.text).toMatch(/<form[^>]*method=["']?post/i);
    expect(await approvals(h)).toHaveLength(1);
  });

  it("approves the step when the confirmation is submitted", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);

    expect((await submit(h, lastLinks(h).approve)).status).toBe(200);
    await whenIdle();

    const after = await getTask(h, task.id);
    expect(after.steps[0]).toMatchObject({
      status: "COMPLETED",
      decidedBy: lead,
    });
    expect(after.status).toBe("COMPLETED");
  });

  it("rejects the step through the reject link", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);

    expect((await submit(h, lastLinks(h).reject)).status).toBe(200);
    await whenIdle();

    const after = await getTask(h, task.id);
    expect(after.steps[0]).toMatchObject({ status: "FAILED", decidedBy: lead });
    expect(after.status).toBe("FAILED");
  });

  it("accepts a link only once", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);
    const { approve: approveLink, reject } = lastLinks(h);

    expect((await submit(h, approveLink)).status).toBe(200);
    expect((await submit(h, approveLink)).status).toBe(400);
    expect((await submit(h, reject)).status).toBe(400);
    expect((await getTask(h, task.id)).steps[0].status).toBe("COMPLETED");
  });

  it("expires links after 10 minutes", async () => {
    fakeDate();
    jest.setSystemTime(new Date("2026-11-20T09:00:00.000Z"));
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);

    await sendLink(h, task, step.id).expect(202);
    const expired = lastLinks(h).approve;
    jest.setSystemTime(new Date("2026-11-20T09:10:01.000Z"));
    expect((await submit(h, expired)).status).toBe(400);
    expect(await approvals(h)).toHaveLength(1);

    await sendLink(h, task, step.id).expect(202);
    const fresh = lastLinks(h).approve;
    jest.setSystemTime(new Date("2026-11-20T09:19:00.000Z"));
    expect((await submit(h, fresh)).status).toBe(200);
  });

  it("invalidates the previous link when a new one is sent", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);

    await sendLink(h, task, step.id).expect(202);
    const first = lastLinks(h).approve;
    await sendLink(h, task, step.id).expect(202);
    const second = lastLinks(h).approve;

    expect((await submit(h, first)).status).toBe(400);
    expect((await submit(h, second)).status).toBe(200);
  });

  it("refuses a tampered token", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);

    const link = lastLinks(h).approve;
    const token = link.searchParams.get("token") ?? "";
    link.searchParams.set(
      "token",
      token.slice(0, -1) + (token.endsWith("a") ? "b" : "a")
    );

    expect((await submit(h, link)).status).toBe(400);
    expect(await approvals(h)).toHaveLength(1);
  });

  it("does not store the token in plain text", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);
    const token = lastLinks(h).approve.searchParams.get("token") ?? "";

    const { sequelize } = platform.getModules().Postgres;
    const [tables] = await sequelize.query(
      "SELECT name FROM sqlite_master WHERE type = 'table'"
    );
    for (const { name } of tables as { name: string }[]) {
      const [rows] = await sequelize.query(`SELECT * FROM "${name}"`);
      expect(JSON.stringify(rows)).not.toContain(token);
    }
  });

  it("stops working once the step is decided from the dashboard", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);
    await sendLink(h, task, step.id).expect(202);

    await approve(h, task.id, step.id, { decision: "APPROVED" }).expect(200);
    await whenIdle();

    expect((await submit(h, lastLinks(h).reject)).status).toBe(400);
    expect((await getTask(h, task.id)).steps[0]).toMatchObject({
      status: "COMPLETED",
      decidedBy: "1001",
    });
  });

  it("validates the request for a link", async () => {
    const h = await setup([reply("unsure", 0.4), reply("sure", 0.9)]);
    const { task, step } = await waitingTask(h);

    expect((await sendLink(h, task, step.id, "not-an-email")).status).toBe(400);
    expect(
      (await sendLink(h, task, "6f1d7a52-2b1e-4c8e-9a51-1b7f6f0c1a01")).status
    ).toBe(404);

    await approve(h, task.id, step.id, { decision: "APPROVED" }).expect(200);
    expect((await sendLink(h, task, step.id)).status).toBe(409);
    expect(h.outbox).toHaveLength(0);
  });
});
