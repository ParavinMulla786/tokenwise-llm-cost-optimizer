import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createAIIntakeHandler } from "../controllers/ai-intake.controller.js";
import { AIIntakeError, createSimulatedDraft } from "../services/ai-intake.service.js";

function appFor(extract: (description: string) => Promise<{ draft: ReturnType<typeof createSimulatedDraft>; simulated: boolean }>) {
  const app = express();
  app.use(express.json());
  app.post("/ai-intake", createAIIntakeHandler(extract));
  return app;
}

describe("AI intake controller fallback", () => {
  it("explains how to configure a missing server-side OpenAI key", async () => {
    const app = appFor(async () => { throw new AIIntakeError("AI_NOT_CONFIGURED"); });
    const result = await request(app).post("/ai-intake").send({ description: "OpenAI GPT-4o workload description" });
    expect(result.status).toBe(503);
    expect(result.body.message).toContain("Set OPENAI_API_KEY in server/.env");
    expect(result.body.manualFallback).toBe(true);
  });

  it("returns a safe, useful manual fallback message for exhausted quota", async () => {
    const app = appFor(async () => { throw new AIIntakeError("AI_QUOTA_EXHAUSTED"); });
    const result = await request(app).post("/ai-intake").send({ description: "OpenAI GPT-4o for some workload" });
    expect(result.status).toBe(503);
    expect(result.body.manualFallback).toBe(true);
    expect(result.body.message).toContain("no API credits");
    expect(JSON.stringify(result.body)).not.toContain("Authorization");
  });

  it("returns simulated status only for mock results", async () => {
    const app = appFor(async (description) => ({ draft: createSimulatedDraft(description), simulated: true }));
    const result = await request(app).post("/ai-intake").send({ description: "OpenAI GPT-4o" });
    expect(result.status).toBe(200);
    expect(result.body.simulated).toBe(true);
    expect(result.body.message).toContain("Development Mock");
  });

  it("returns validation failures with manual fallback", async () => {
    const app = appFor(async () => ({ draft: createSimulatedDraft("OpenAI GPT-4o"), simulated: true }));
    const result = await request(app).post("/ai-intake").send({ description: "short" });
    expect(result.status).toBe(400);
    expect(result.body.manualFallback).toBe(true);
  });

  it("returns safe budget exhaustion status for the frontend", async () => {
    const app = appFor(async () => {
      throw Object.assign(new AIIntakeError("AI_BUDGET_EXHAUSTED"), {
        details: { limitUsd: 5, remainingUsd: 0, resetAt: "2026-12-21T00:00:00.000Z" },
      });
    });
    const result = await request(app).post("/ai-intake").send({ description: "OpenAI GPT-4o workload description" });
    expect(result.status).toBe(429);
    expect(result.body.budget).toEqual({ limitUsd: 5, remainingUsd: 0, resetAt: "2026-12-21T00:00:00.000Z" });
    expect(result.body.manualFallback).toBe(true);
  });

  it("fails closed with manual fallback when budget tracking is unavailable", async () => {
    const app = appFor(async () => { throw new AIIntakeError("AI_BUDGET_UNAVAILABLE"); });
    const result = await request(app).post("/ai-intake").send({ description: "OpenAI GPT-4o workload description" });
    expect(result.status).toBe(503);
    expect(result.body.message).toContain("budget tracking");
    expect(result.body.manualFallback).toBe(true);
  });
});
