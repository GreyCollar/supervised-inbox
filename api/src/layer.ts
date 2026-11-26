import * as link from "@canmingir/link-express/link";
import Agent from "./models/Agent";
import AgentSeed from "./seeds/Agent.json";
import LLMLog from "./models/LLMLog";
import ModelPricing from "./models/ModelPricing";
import ModelPricingSeed from "./seeds/ModelPricing.json";
import Step from "./models/Step";
import StepSeed from "./seeds/Step.json";
import Task from "./models/Task";
import TaskSeed from "./seeds/Task.json";
import agents from "./routes/agents";
import approvals from "./routes/approvals";
import chaos from "./lib/chaos";
import config from "../config";
import events from "./routes/events";
import mockTools from "./mocks/tools";
import modelPricings from "./routes/modelPricings";
import simulator from "./functions/simulator";
import statistics from "./routes/statistics";
import tasks from "./routes/tasks";

const TEAM_ID = "add6dfa4-45ba-4da2-bc5c-5a529610b52f";

function inbox({ demo }: { demo: boolean }): link.LayerDefinition {
  return {
    name: "inbox",
    setup(ctx) {
      [Agent, Task, Step, LLMLog, ModelPricing].forEach((model) =>
        ctx.contribute(link.points.models, model)
      );

      const seeds = demo
        ? [AgentSeed, TaskSeed, StepSeed, ModelPricingSeed]
        : [AgentSeed];
      const names = demo
        ? ["Agent", "Task", "Step", "ModelPricing"]
        : ["Agent"];
      seeds.forEach(({ sequence, seed }, index) =>
        ctx.contribute(link.points.seeds, {
          model: names[index],
          sequence,
          seed,
        })
      );

      if (config.inbox.chaos) {
        ctx.contribute(link.points.middleware, {
          name: "chaos",
          handler: chaos,
        });
      }

      ctx.contribute(link.points.routes, { path: "/tasks", router: tasks });
      ctx.contribute(link.points.routes, {
        path: "/approvals",
        router: approvals,
      });
      ctx.contribute(link.points.routes, { path: "/agents", router: agents });
      ctx.contribute(link.points.routes, {
        path: "/model-pricings",
        router: modelPricings,
      });
      ctx.contribute(link.points.routes, {
        path: "/statistics",
        router: statistics,
      });
      if (config.inbox.mockTools) {
        ctx.contribute(link.points.routes, {
          path: "/tools",
          router: mockTools.tools,
        });
        ctx.contribute(link.points.routes, {
          path: "/agents",
          router: mockTools.agents,
        });
      }
      ctx.contribute(link.points.routes, {
        path: "/events",
        router: events,
        public: true,
      });

      let stopSimulator: (() => void) | null = null;

      ctx.on("ready", () => {
        if (!demo || config.inbox.simulateEveryMs <= 0) return;
        stopSimulator = simulator.start({
          teamId: TEAM_ID,
          everyMs: config.inbox.simulateEveryMs,
        });
        ctx.log(
          `simulator: a new task every ${config.inbox.simulateEveryMs}ms`
        );
      });

      ctx.on("drain", () => {
        stopSimulator?.();
      });
    },
  };
}

export default inbox;
