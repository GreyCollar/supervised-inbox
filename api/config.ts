const config = {
  project: {
    name: "supervised-inbox",
    version: "0.0.1",
    label: "Team",
  },
  postgres: {
    uri: "sqlite:///:memory:",
    debug: process.env.LOG_SQL === "1",
    sync: true,
  },
  agent: {
    confidenceThreshold: 0.7,
    maxAttempts: 3,
  },
  inbox: {
    publicUrl: process.env.PUBLIC_URL ?? "http://localhost:4000",
    simulateEveryMs: Number(process.env.SIMULATE_EVERY_MS ?? 20_000),
    chaos: process.env.CHAOS === "1",
    mockTools: process.env.MOCK_TOOLS === "1",
    llmFailureRate: Number(process.env.LLM_FAILURE_RATE ?? 0.2),
    llmSeed: Number(process.env.LLM_SEED ?? 42),
  },
};

export default config;
