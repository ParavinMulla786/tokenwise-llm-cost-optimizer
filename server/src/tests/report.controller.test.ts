import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createGetPublicReport, createSubmitReport } from "../controllers/report.controller.js";
import { ReportPersistenceError } from "../services/report.service.js";
import { createReportSubmissionLimiter } from "../routes/report.routes.js";

const validBody = {
  workloads: [{ id: 1, provider: "OpenAI", model: "GPT-4o", requests: 100, inputTokens: 100, outputTokens: 50, taskType: "General", qualityRequirement: "Balanced", repeatedPrefixPercent: 0, batchEligibilityPercent: 0 }],
  email: "person@example.com",
  consent: true,
};

function testApp(service: object) {
  const app = express();
  app.use(express.json());
  app.post("/reports/email", createSubmitReport(service as never));
  app.get("/reports/:reportId", createGetPublicReport(service as never));
  return app;
}

describe("report controller", () => {
  it("requires valid email and explicit consent", async () => {
    const service = { submit: vi.fn(), getPublic: vi.fn() };
    const app = testApp(service);
    const noConsent = await request(app).post("/reports/email").send({ ...validBody, consent: false });
    const badEmail = await request(app).post("/reports/email").send({ ...validBody, email: "bad" });
    const longName = await request(app).post("/reports/email").send({ ...validBody, name: "n".repeat(121) });
    const honeypot = await request(app).post("/reports/email").send({ ...validBody, website: "spam.example" });
    const invalidRole = await request(app).post("/reports/email").send({ ...validBody, role: "Unknown" });
    expect(noConsent.status).toBe(400);
    expect(badEmail.status).toBe(400);
    expect(longName.status).toBe(400);
    expect(honeypot.status).toBe(400);
    expect(invalidRole.status).toBe(400);
    expect(service.submit).not.toHaveBeenCalled();
  });

  it("returns a safe unavailable response without provider details", async () => {
    const service = { submit: vi.fn().mockRejectedValue(new Error("secret database payload")), getPublic: vi.fn() };
    const response = await request(testApp(service)).post("/reports/email").send(validBody);
    expect(response.status).toBe(500);
    expect(response.body.message).not.toContain("secret");
  });

  it("returns 503 and a safe message when report persistence fails", async () => {
    const service = { submit: vi.fn().mockRejectedValue(new ReportPersistenceError()), getPublic: vi.fn() };
    const response = await request(testApp(service)).post("/reports/email").send(validBody);
    expect(response.status).toBe(503);
    expect(response.body.message).toContain("storage is temporarily unavailable");
    expect(response.body.message).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("returns 404 for an invalid or missing public report id", async () => {
    const service = { submit: vi.fn(), getPublic: vi.fn() };
    const response = await request(testApp(service)).get("/reports/not-a-uuid");
    expect(response.status).toBe(404);
    expect(service.getPublic).not.toHaveBeenCalled();
  });

  it("rate limits repeated report submissions", async () => {
    const service = { submit: vi.fn().mockResolvedValue({
      existing: false,
      report: { id: "11111111-1111-4111-8111-111111111111", url: "https://example.test/report", createdAt: "2026-12-20T00:00:00Z", summary: {}, pricingVersion: "2026-12-20", assumptions: [] },
      email: { status: "sent" },
    }), getPublic: vi.fn() };
    const app = express();
    app.use(express.json());
    app.post("/reports/email", createReportSubmissionLimiter(1), createSubmitReport(service as never));
    const first = await request(app).post("/reports/email").send(validBody);
    const second = await request(app).post("/reports/email").send(validBody);
    expect(first.status).toBe(201);
    expect(second.status).toBe(429);
    expect(service.submit).toHaveBeenCalledOnce();
  });
});
