import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createPublicReportPage, publicReportPreview } from "../controllers/public-report.controller.js";
import { renderPublicReportHtml, reportShareUrls } from "../services/public-report-html.js";
import type { StoredPublicReport } from "../services/report.service.js";

const report: StoredPublicReport = {
  reportId: "11111111-1111-4111-8111-111111111111",
  createdAt: "2026-12-20T00:00:00.000Z",
  pricingVersion: "2026-12-20",
  summary: {
    currency: "USD",
    totalWorkloads: 2,
    pricedWorkloads: 1,
    unpricedWorkloads: 1,
    pricingAvailableForAll: false,
    pricedWorkloadCurrentMonthlyCostUsd: 12.34,
    estimatedOptimizedMonthlyCostUsd: null,
    estimatedMonthlySavingsUsd: null,
    estimatedSavingsPercent: null,
  },
  assumptions: ["Cached input savings are estimated.", "No private workload names are stored."],
};

describe("public report HTML and sharing", () => {
  it("renders crawler-visible metadata and aggregate content before scripts", () => {
    const html = renderPublicReportHtml(report, "https://api.example.test/api/v1", "https://tokenwise.example.test");
    expect(html).toContain('<link rel="canonical" href="https://api.example.test/public/reports/11111111-1111-4111-8111-111111111111">');
    expect(html).toContain('<meta property="og:title"');
    expect(html).toContain('<meta property="og:image" content="https://api.example.test/public/reports/report-preview.svg">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain("Current monthly cost for priced workloads");
    expect(html).toContain("Savings could not be estimated");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("email");
    expect(html).not.toContain("company");
    expect(html).not.toContain("workload description");
  });

  it("shows annual savings only when the saved monthly savings value exists", () => {
    const complete: StoredPublicReport = {
      ...report,
      summary: { ...report.summary, pricedWorkloads: 2, unpricedWorkloads: 0, pricingAvailableForAll: true, estimatedMonthlySavingsUsd: 3, estimatedOptimizedMonthlyCostUsd: 9.34, estimatedSavingsPercent: 24.3 },
    };
    const html = renderPublicReportHtml(complete, "https://api.example.test/api/v1", "https://tokenwise.example.test");
    expect(html).toContain("Estimated annual savings: $36.00");
    expect(html).toContain("$3.00");
  });

  it("constructs social links with only the public report URL", () => {
    const url = "https://api.example.test/public/reports/11111111-1111-4111-8111-111111111111";
    const links = reportShareUrls(url);
    expect(new URL(links.linkedIn).searchParams.get("url")).toBe(url);
    expect([...new URL(links.linkedIn).searchParams.keys()]).toEqual(["url"]);
    expect(new URL(links.x).searchParams.get("url")).toBe(url);
    expect([...new URL(links.x).searchParams.keys()]).toEqual(["url"]);
  });

  it("serves report HTML, safe not-found states, and a reusable generic preview", async () => {
    const service = { getPublic: vi.fn().mockResolvedValue(report) };
    const app = express();
    app.get("/public/reports/report-preview.svg", publicReportPreview);
    app.get("/public/reports/:reportId", createPublicReportPage(service as never));
    const page = await request(app).get(`/public/reports/${report.reportId}`).set("Accept", "text/html");
    const invalid = await request(app).get("/public/reports/nope");
    const image = await request(app).get("/public/reports/report-preview.svg");
    expect(page.status).toBe(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(page.text).toContain("og:url");
    expect(invalid.status).toBe(404);
    expect(invalid.text).not.toContain("stack");
    expect(image.status).toBe(200);
    expect(image.headers["content-type"]).toContain("image/svg+xml");
    const imageMarkup = Buffer.isBuffer(image.body) ? image.body.toString("utf8") : String(image.body);
    expect(imageMarkup).toContain("LLM Cost Optimization");
    expect(imageMarkup).not.toContain("$12.34");
  });

  it("returns safe not-found and unavailable HTML without leaking backend details", async () => {
    const missing = { getPublic: vi.fn().mockResolvedValue(null) };
    const unavailable = { getPublic: vi.fn().mockRejectedValue(new Error("private database text")) };
    const make = (service: object) => {
      const app = express();
      app.get("/public/reports/:reportId", createPublicReportPage(service as never));
      return app;
    };
    const noReport = await request(make(missing)).get(`/public/reports/${report.reportId}`);
    const failed = await request(make(unavailable)).get(`/public/reports/${report.reportId}`);
    expect(noReport.status).toBe(404);
    expect(failed.status).toBe(503);
    expect(failed.text).not.toContain("private database text");
  });
});
