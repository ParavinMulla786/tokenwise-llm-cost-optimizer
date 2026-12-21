import { describe, expect, it, vi } from "vitest";
import {
  createReportService,
  type ReportMailer,
  type ReportRepository,
  type StoredReportLead,
} from "../services/report.service.js";
import type { PublicReportSummary } from "../schemas/report.schema.js";

const summary: PublicReportSummary = {
  currency: "USD",
  totalWorkloads: 1,
  pricedWorkloads: 1,
  unpricedWorkloads: 0,
  pricingAvailableForAll: true,
  pricedWorkloadCurrentMonthlyCostUsd: 10,
  estimatedOptimizedMonthlyCostUsd: 8,
  estimatedMonthlySavingsUsd: 2,
  estimatedSavingsPercent: 20,
};

function setup(overrides: Partial<ReportRepository> = {}, mailer: ReportMailer | null = { send: vi.fn().mockResolvedValue("email-id") }) {
  const record: StoredReportLead = {
    reportId: "11111111-1111-4111-8111-111111111111",
    leadId: "22222222-2222-4222-8222-222222222222",
    createdAt: "2026-12-20T00:00:00.000Z",
    deliveryStatus: "pending",
    existing: false,
  };
  const repository: ReportRepository = {
    createReportAndLead: vi.fn().mockResolvedValue(record),
    claimEmailDelivery: vi.fn().mockResolvedValue(true),
    finishEmailDelivery: vi.fn().mockResolvedValue(undefined),
    getPublicReport: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
  return { service: createReportService(repository, mailer, "https://api.example.test/api/v1"), repository, mailer, record };
}

const input = {
  workloads: [{ id: 1, provider: "OpenAI" as const, model: "GPT-4o", requests: 100, inputTokens: 100, outputTokens: 50, taskType: "General" as const, qualityRequirement: "Balanced" as const, repeatedPrefixPercent: 0, batchEligibilityPercent: 0 }],
  email: "customer@example.test",
  role: "Engineering" as const,
  monthlySpendRange: "$10k-$50k" as const,
  consent: true as const,
};

describe("report lead service", () => {
  it("stores only aggregate report data and reports confirmed Resend acceptance", async () => {
    const { service, repository, mailer } = setup();
    const result = await service.submit(input);
    expect(result.email.status).toBe("sent");
    expect(result.report.url).toBe("https://api.example.test/public/reports/11111111-1111-4111-8111-111111111111");
    const stored = vi.mocked(repository.createReportAndLead).mock.calls[0]![0];
    expect(stored.summary.totalWorkloads).toBe(1);
    expect(stored.role).toBe("Engineering");
    expect(stored.monthlySpendRange).toBe("$10k-$50k");
    expect(JSON.stringify(stored)).not.toContain("GPT-4o");
    expect(vi.mocked(mailer!.send).mock.calls[0]![1]).toBe("tokenwise-report/22222222-2222-4222-8222-222222222222");
  });

  it("does not claim email success when configuration is missing", async () => {
    const { service, repository } = setup({}, null);
    const result = await service.submit(input);
    expect(result.email.status).toBe("failed");
    expect(repository.finishEmailDelivery).toHaveBeenCalledWith("22222222-2222-4222-8222-222222222222", { status: "failed" });
  });

  it("keeps persisted report available when provider send fails", async () => {
    const mailer: ReportMailer = { send: vi.fn().mockRejectedValue(new Error("private provider detail")) };
    const { service } = setup({}, mailer);
    const result = await service.submit(input);
    expect(result.email.status).toBe("failed");
    expect(JSON.stringify(result)).not.toContain("private provider detail");
    expect(result.report.id).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("does not send again for an existing report lead", async () => {
    const { service, repository, mailer } = setup({
      createReportAndLead: vi.fn().mockResolvedValue({
        reportId: "11111111-1111-4111-8111-111111111111",
        leadId: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-12-20T00:00:00.000Z",
        deliveryStatus: "sent",
        existing: true,
      }),
    });
    const result = await service.submit(input);
    expect(result.existing).toBe(true);
    expect(repository.claimEmailDelivery).not.toHaveBeenCalled();
    expect(mailer!.send).not.toHaveBeenCalled();
  });

  it("keeps unknown pricing unavailable in the public report summary", async () => {
    const { service, repository } = setup();
    const unknownInput = {
      ...input,
      workloads: [{ ...input.workloads[0], provider: "OpenAI" as const, model: "Unlisted model" }],
    };
    await service.submit(unknownInput);
    const stored = vi.mocked(repository.createReportAndLead).mock.calls[0]![0];
    expect(stored.summary.pricingAvailableForAll).toBe(false);
    expect(stored.summary.unpricedWorkloads).toBe(1);
    expect(stored.summary.estimatedMonthlySavingsUsd).toBeNull();
    expect(stored.summary.estimatedOptimizedMonthlyCostUsd).toBeNull();
  });

  it("returns public aggregate data from the repository without lead fields", async () => {
    const { service, repository } = setup({ getPublicReport: vi.fn().mockResolvedValue({
      reportId: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-12-20T00:00:00.000Z",
      summary,
      pricingVersion: "2026-12-20",
      assumptions: ["Aggregate only"],
    }) });
    const result = await service.getPublic("11111111-1111-4111-8111-111111111111");
    expect(result).toEqual(expect.objectContaining({ summary }));
    expect(JSON.stringify(result)).not.toContain("customer@example.test");
    expect(repository.getPublicReport).toHaveBeenCalledOnce();
  });
});
