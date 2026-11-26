import {
  AVA,
  type Harness,
  KEREM,
  LEIA,
  OTHER_TEAM_ID,
  TEAM_ID,
  asTeam,
  setup,
  teardown,
} from "./helpers";
import platform from "@canmingir/link-express";

const MISSING = "6f1d7a52-2b1e-4c8e-9a51-1b7f6f0c1a01";

async function rowsWith(...values: string[]): Promise<number> {
  const { sequelize } = platform.getModules().Postgres;
  const [tables] = await sequelize.query(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  );
  let count = 0;
  for (const { name } of tables as { name: string }[]) {
    const [rows] = await sequelize.query(`SELECT * FROM "${name}"`);
    for (const row of rows as Record<string, unknown>[]) {
      const cells = Object.values(row).map(String);
      if (values.every((value) => cells.includes(value))) count += 1;
    }
  }
  return count;
}

interface VariableJson {
  key: string;
  required: boolean;
  secret: boolean;
  isSet: boolean;
  value?: string | null;
  source: "TEAM" | "AGENT" | null;
}

interface AgentToolJson {
  id: string;
  enabledBy: "TEAM" | "AGENT";
  variables: VariableJson[];
  missingVariables: string[];
}

async function agentTools(h: Harness, agentId: string) {
  const res = await h.http.get(`/agents/${agentId}/tools`);
  if (res.status !== 200)
    throw new Error(`GET /agents/${agentId}/tools returned ${res.status}`);
  return res.body as AgentToolJson[];
}

async function tool(h: Harness, agentId: string, toolId: string) {
  return (await agentTools(h, agentId)).find((item) => item.id === toolId);
}

async function variable(
  h: Harness,
  agentId: string,
  toolId: string,
  key: string
) {
  const found = await tool(h, agentId, toolId);
  if (!found) throw new Error(`${toolId} is not available to ${agentId}`);
  return found.variables.find((item) => item.key === key);
}

async function ok<T extends { status: number; body: unknown }>(
  promise: PromiseLike<T>
): Promise<T> {
  const res = await promise;
  if (res.status < 200 || res.status >= 300)
    throw new Error(`expected 2xx, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res;
}

const enableForTeam = (h: Harness, toolId: string) =>
  ok(h.http.put(`/tools/${toolId}/team`));

const enableForAgent = (h: Harness, agentId: string, toolId: string) =>
  ok(h.http.put(`/agents/${agentId}/tools/${toolId}`));

const setTeamValue = (h: Harness, toolId: string, key: string, value: string) =>
  ok(h.http.put(`/tools/${toolId}/variables/${key}`).send({ value }));

const setAgentValue = (
  h: Harness,
  agentId: string,
  toolId: string,
  key: string,
  value: string
) =>
  ok(
    h.http
      .put(`/agents/${agentId}/tools/${toolId}/variables/${key}`)
      .send({ value })
  );

describe("B4 - tools", () => {
  afterAll(teardown);

  describe("catalog", () => {
    it("lists the tools from tools.json with their variables", async () => {
      const h = await setup([]);
      const res = await h.http.get("/tools");

      expect(res.status).toBe(200);
      expect(res.body.map((item: { id: string }) => item.id)).toEqual(
        expect.arrayContaining(["fedex", "crm", "servicenow", "gdrive"])
      );
      const fedex = res.body.find((item: { id: string }) => item.id === "fedex");
      expect(fedex.variables).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: "API_KEY",
            required: true,
            secret: true,
          }),
        ])
      );
    });

    it("returns 404 for a tool that is not in the catalog", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await enableForAgent(h, AVA, "crm");

      expect((await h.http.put("/tools/telegraph/team")).status).toBe(404);
      expect(
        (await h.http.put(`/agents/${AVA}/tools/telegraph`)).status
      ).toBe(404);
    });
  });

  describe("enabling", () => {
    it("starts with no tools for an agent", async () => {
      const h = await setup([]);

      expect(await agentTools(h, AVA)).toEqual([]);
    });

    it("makes a tool enabled for the team available to every agent of the team", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");

      expect(await tool(h, AVA, "fedex")).toMatchObject({ enabledBy: "TEAM" });
      expect(await tool(h, KEREM, "fedex")).toMatchObject({
        enabledBy: "TEAM",
      });
    });

    it("removes a tool from every agent when it is disabled for the team", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await ok(h.http.delete("/tools/fedex/team"));

      expect(await tool(h, AVA, "fedex")).toBeUndefined();
      expect(await tool(h, KEREM, "fedex")).toBeUndefined();
    });

    it("makes a tool enabled for one agent available only to that agent", async () => {
      const h = await setup([]);
      await enableForAgent(h, AVA, "crm");

      expect(await tool(h, AVA, "crm")).toMatchObject({ enabledBy: "AGENT" });
      expect(await tool(h, KEREM, "crm")).toBeUndefined();
    });

    it("disables a tool for one agent", async () => {
      const h = await setup([]);
      await enableForAgent(h, AVA, "crm");
      await ok(h.http.delete(`/agents/${AVA}/tools/crm`));

      expect(await tool(h, AVA, "crm")).toBeUndefined();
    });

    it("does not duplicate a tool that is enabled twice", async () => {
      const h = await setup([]);
      const teamRows = await rowsWith(TEAM_ID);
      await enableForTeam(h, "crm");
      const perTeamTool = (await rowsWith(TEAM_ID)) - teamRows;
      await enableForTeam(h, "fedex");
      await enableForTeam(h, "fedex");
      expect((await rowsWith(TEAM_ID)) - teamRows).toBe(2 * perTeamTool);

      const agentRows = await rowsWith(AVA);
      await enableForAgent(h, AVA, "gdrive");
      const perAgentTool = (await rowsWith(AVA)) - agentRows;
      await enableForAgent(h, AVA, "servicenow");
      await enableForAgent(h, AVA, "servicenow");
      expect((await rowsWith(AVA)) - agentRows).toBe(2 * perAgentTool);

      const ids = (await agentTools(h, AVA)).map((item) => item.id).sort();
      expect(ids).toEqual(["crm", "fedex", "gdrive", "servicenow"]);

      await ok(h.http.delete("/tools/fedex/team"));
      await ok(h.http.delete(`/agents/${AVA}/tools/servicenow`));
      expect(await tool(h, AVA, "fedex")).toBeUndefined();
      expect(await tool(h, AVA, "servicenow")).toBeUndefined();
    });

    it("does not duplicate a tool that is enabled several times at once", async () => {
      const h = await setup([]);
      const teamRows = await rowsWith(TEAM_ID);
      await enableForTeam(h, "crm");
      const perTeamTool = (await rowsWith(TEAM_ID)) - teamRows;
      await Promise.all([1, 2, 3, 4, 5].map(() => enableForTeam(h, "fedex")));
      expect((await rowsWith(TEAM_ID)) - teamRows).toBe(2 * perTeamTool);

      await ok(h.http.delete("/tools/fedex/team"));
      expect(await tool(h, AVA, "fedex")).toBeUndefined();
    });
  });

  describe("variables", () => {
    it("shows a team value to every agent of the team", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "740561073");

      for (const agentId of [AVA, KEREM]) {
        expect(
          await variable(h, agentId, "fedex", "ACCOUNT_NUMBER")
        ).toMatchObject({ value: "740561073", source: "TEAM", isSet: true });
      }
    });

    it("lets an agent value override the team value for that agent only", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "740561073");
      await setAgentValue(h, AVA, "fedex", "ACCOUNT_NUMBER", "510087020");

      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        value: "510087020",
        source: "AGENT",
      });
      expect(
        await variable(h, KEREM, "fedex", "ACCOUNT_NUMBER")
      ).toMatchObject({ value: "740561073", source: "TEAM" });
    });

    it("brings the team value back when the agent value is deleted", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "740561073");
      await setAgentValue(h, AVA, "fedex", "ACCOUNT_NUMBER", "510087020");
      await ok(
        h.http.delete(`/agents/${AVA}/tools/fedex/variables/ACCOUNT_NUMBER`)
      );

      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        value: "740561073",
        source: "TEAM",
      });
    });

    it("works for a tool enabled only for the agent", async () => {
      const h = await setup([]);
      await enableForAgent(h, AVA, "crm");
      await setAgentValue(h, AVA, "crm", "BASE_URL", "https://crm.telco.test");

      expect(await variable(h, AVA, "crm", "BASE_URL")).toMatchObject({
        value: "https://crm.telco.test",
        source: "AGENT",
      });
    });

    it("replaces a value that is set twice", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "acct-team-0041");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "acct-team-0041");
      expect(await rowsWith("acct-team-0041")).toBeLessThanOrEqual(1);

      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "acct-team-0042");
      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        value: "acct-team-0042",
      });
      expect(await rowsWith("acct-team-0041")).toBe(0);

      await ok(h.http.delete("/tools/fedex/variables/ACCOUNT_NUMBER"));
      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        isSet: false,
        source: null,
      });
    });

    it("keeps a single agent value when it is set several times at once", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "740561073");
      await Promise.all(
        [1, 2, 3, 4, 5].map(() =>
          setAgentValue(h, AVA, "fedex", "ACCOUNT_NUMBER", "acct-ava-0077")
        )
      );
      expect(await rowsWith("acct-ava-0077")).toBeLessThanOrEqual(1);
      await ok(
        h.http.delete(`/agents/${AVA}/tools/fedex/variables/ACCOUNT_NUMBER`)
      );

      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        value: "740561073",
        source: "TEAM",
      });
    });

    it("rejects a variable the tool does not define", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");

      expect(
        (
          await h.http
            .put("/tools/fedex/variables/PASSWORD")
            .send({ value: "x" })
        ).status
      ).toBe(400);
      expect(
        (
          await h.http
            .put(`/agents/${AVA}/tools/fedex/variables/PASSWORD`)
            .send({ value: "x" })
        ).status
      ).toBe(400);
    });

    it("lists the required variables that are not set", async () => {
      const h = await setup([]);
      await enableForTeam(h, "fedex");

      expect((await tool(h, AVA, "fedex"))?.missingVariables.sort()).toEqual([
        "ACCOUNT_NUMBER",
        "API_KEY",
      ]);

      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "740561073");
      await setAgentValue(h, AVA, "fedex", "API_KEY", "fx-live-0001");

      expect((await tool(h, AVA, "fedex"))?.missingVariables).toEqual([]);
      expect((await tool(h, KEREM, "fedex"))?.missingVariables).toEqual([
        "API_KEY",
      ]);
    });
  });

  describe("secrets", () => {
    it("never returns the value of a secret variable", async () => {
      const h = await setup([]);
      const secrets = ["fx-live-TEAM-9f3a71", "fx-live-AVA-c02be4"];
      await enableForTeam(h, "fedex");

      const responses = [
        await setTeamValue(h, "fedex", "API_KEY", secrets[0]),
        await setAgentValue(h, AVA, "fedex", "API_KEY", secrets[1]),
        await h.http.get(`/agents/${AVA}/tools`),
        await h.http.get(`/agents/${KEREM}/tools`),
        await h.http.get("/tools"),
      ];

      for (const res of responses) {
        const text = JSON.stringify(res.body ?? "") + (res.text ?? "");
        for (const secret of secrets) expect(text).not.toContain(secret);
      }

      expect(await variable(h, AVA, "fedex", "API_KEY")).toMatchObject({
        secret: true,
        isSet: true,
        source: "AGENT",
      });
      expect(await variable(h, KEREM, "fedex", "API_KEY")).toMatchObject({
        secret: true,
        isSet: true,
        source: "TEAM",
      });
    });
  });

  describe("team isolation", () => {
    it("returns 404 for an agent of another team or an unknown agent", async () => {
      const h = await setup([]);
      expect((await h.http.get(`/agents/${AVA}/tools`)).status).toBe(200);

      for (const agentId of [LEIA, MISSING]) {
        expect((await h.http.get(`/agents/${agentId}/tools`)).status).toBe(
          404
        );
        expect(
          (await h.http.put(`/agents/${agentId}/tools/fedex`)).status
        ).toBe(404);
        expect(
          (
            await h.http
              .put(`/agents/${agentId}/tools/fedex/variables/ACCOUNT_NUMBER`)
              .send({ value: "x" })
          ).status
        ).toBe(404);
      }
    });

    it("does not show one team's tools or values to another team", async () => {
      const h = await setup([]);
      asTeam(OTHER_TEAM_ID);
      await enableForTeam(h, "fedex");
      await setTeamValue(h, "fedex", "ACCOUNT_NUMBER", "galactic-001");
      await setAgentValue(h, LEIA, "fedex", "DEFAULT_SERVICE", "hyperspace");

      asTeam(TEAM_ID);
      expect(await tool(h, AVA, "fedex")).toBeUndefined();

      await enableForTeam(h, "fedex");
      expect(await variable(h, AVA, "fedex", "ACCOUNT_NUMBER")).toMatchObject({
        isSet: false,
        source: null,
      });
      expect(
        await variable(h, AVA, "fedex", "DEFAULT_SERVICE")
      ).toMatchObject({ isSet: false, source: null });

      asTeam(OTHER_TEAM_ID);
      expect(await variable(h, LEIA, "fedex", "ACCOUNT_NUMBER")).toMatchObject(
        { value: "galactic-001", source: "TEAM" }
      );
    });
  });
});
