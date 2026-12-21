import { createHash } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import { env } from "../config/env.js";
import { PRICING_VERSION } from "../data/pricing.js";
import type { SubmitReportInput, PublicReportSummary } from "../schemas/report.schema.js";
import { optimizeWorkloads } from "./optimization.service.js";
import { reportRepository } from "../repositories/supabase-report.repository.js";
import { publicReportUrl } from "./public-report-html.js";

export type EmailDeliveryStatus = "pending" | "sending" | "sent" | "failed";

export type StoredReportLead = {
  reportId: string;
  leadId: string;
  createdAt: string;
  deliveryStatus: EmailDeliveryStatus;
  existing: boolean;
};

export type StoredPublicReport = {
  reportId: string;
  createdAt: string;
  summary: PublicReportSummary;
  pricingVersion: string;
  assumptions: string[];
};

export interface ReportRepository {
  createReportAndLead(input: {
    fingerprint: string;
    email: string;
    name?: string;
    company?: string;
    role?: string;
    monthlySpendRange?: string;
    consent: true;
    summary: PublicReportSummary;
    pricingVersion: string;
    assumptions: string[];
  }): Promise<StoredReportLead>;
  claimEmailDelivery(leadId: string): Promise<boolean>;
  finishEmailDelivery(leadId: string, result: { status: "sent" | "failed"; providerEmailId?: string }): Promise<void>;
  getPublicReport(reportId: string): Promise<StoredPublicReport | null>;
}

export interface ReportMailer {
  send(input: { to: string; reportUrl: string; summary: PublicReportSummary }, idempotencyKey: string): Promise<string>;
}

export class ReportPersistenceError extends Error {
  constructor() {
    super("REPORT_PERSISTENCE_UNAVAILABLE");
    this.name = "ReportPersistenceError";
  }
}

export function createResendReportMailer(apiKey: string, fromEmail: string): ReportMailer {
  const resend = new Resend(apiKey);
  return {
    async send(input, idempotencyKey) {
      const savingsLine = input.summary.estimatedMonthlySavingsUsd === null
        ? "Estimated savings are unavailable because one or more workload models have no verified pricing."
        : `Estimated monthly savings: $${input.summary.estimatedMonthlySavingsUsd.toFixed(2)}.`;
      const pricingLine = input.summary.pricingAvailableForAll
        ? "Pricing was available for every workload."
        : `Pricing was unavailable for ${input.summary.unpricedWorkloads} workload(s); full savings could not be estimated.`;
      const caveat = "These are projections based on the saved pricing snapshot and assumptions. They are not guaranteed provider billing reductions.";
      const text = [
        "Your TokenWise cost report is ready.",
        `Estimated current monthly cost (priced workloads): $${input.summary.pricedWorkloadCurrentMonthlyCostUsd.toFixed(2)}.`,
        savingsLine,
        pricingLine,
        caveat,
        `Public report: ${input.reportUrl}`,
      ].join("\n\n");
      const safeReportUrl = input.reportUrl.replaceAll("&", "&amp;").replaceAll("\"", "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      const html = `<p>Your TokenWise cost report is ready.</p><p>Estimated current monthly cost (priced workloads): $${input.summary.pricedWorkloadCurrentMonthlyCostUsd.toFixed(2)}.</p><p>${savingsLine}</p><p>${pricingLine}</p><p>${caveat}</p><p><a href="${safeReportUrl}">View public report</a></p>`;
      const result = await resend.emails.send({
        from: `TokenWise <${fromEmail}>`,
        to: [input.to],
        subject: "Your TokenWise AI cost report",
        text,
        html,
      }, { idempotencyKey });
      if (result.error || !result.data?.id) throw new Error("REPORT_EMAIL_SEND_FAILED");
      return result.data.id;
    },
  };
}

function publicSummary(result: ReturnType<typeof optimizeWorkloads>): PublicReportSummary {
  const allPricing = result.summary.unpricedWorkloads === 0;
  return {
    currency: "USD",
    totalWorkloads: result.summary.totalWorkloads,
    pricedWorkloads: result.summary.pricedWorkloads,
    unpricedWorkloads: result.summary.unpricedWorkloads,
    pricingAvailableForAll: allPricing,
    pricedWorkloadCurrentMonthlyCostUsd: result.summary.currentMonthlyCost,
    estimatedOptimizedMonthlyCostUsd: allPricing ? result.summary.finalMonthlyCost : null,
    estimatedMonthlySavingsUsd: allPricing ? result.summary.totalMonthlySavings : null,
    estimatedSavingsPercent: allPricing ? result.summary.savingsPercentage : null,
  };
}

const assumptions = [
  "Costs use the saved TokenWise pricing catalog snapshot.",
  "Workloads with unavailable pricing are excluded from priced subtotals; complete savings are unavailable when any workload is unpriced.",
  "Caching and batch reductions are estimates and depend on provider eligibility and workload behavior.",
  "No hypothetical capacity offer is included.",
];

export function createReportService(
  repository: ReportRepository,
  mailer: ReportMailer | null,
  publicApiUrl: string
) {
  const reportBase = publicApiUrl.replace(/\/$/, "");

  return {
    async submit(input: SubmitReportInput) {
      const calculation = optimizeWorkloads(input.workloads, { capacityOfferEligible: false });
      const summary = publicSummary(calculation);
      const fingerprint = createHash("sha256")
        .update(JSON.stringify(input.workloads))
        .digest("hex");
      const assumptionsSnapshot = assumptions;

      let record: StoredReportLead;
      try {
        record = await repository.createReportAndLead({
          fingerprint,
          email: input.email,
          name: input.name,
          company: input.company,
          role: input.role,
          monthlySpendRange: input.monthlySpendRange,
          consent: true,
          summary,
          pricingVersion: PRICING_VERSION,
          assumptions: assumptionsSnapshot,
        });
      } catch {
        throw new ReportPersistenceError();
      }

      let deliveryStatus = record.deliveryStatus;
      if (deliveryStatus === "pending") {
        let claimed = false;
        try { claimed = await repository.claimEmailDelivery(record.leadId); } catch { claimed = false; }
        if (!claimed) {
          deliveryStatus = "sending";
        } else if (!mailer || !reportBase || (env.NODE_ENV === "production" && !reportBase.startsWith("https://"))) {
          try {
            await repository.finishEmailDelivery(record.leadId, { status: "failed" });
            deliveryStatus = "failed";
          } catch {
            deliveryStatus = "sending";
          }
        } else {
          let providerEmailId: string | null = null;
          try {
            const reportUrl = publicReportUrl(record.reportId, publicApiUrl);
            providerEmailId = await mailer.send(
              { to: input.email, reportUrl, summary },
              `tokenwise-report/${record.leadId}`
            );
          } catch {
            try {
              await repository.finishEmailDelivery(record.leadId, { status: "failed" });
              deliveryStatus = "failed";
            } catch {
              deliveryStatus = "sending";
            }
          }
          if (deliveryStatus === "pending" && providerEmailId !== null) {
            try {
            await repository.finishEmailDelivery(record.leadId, { status: "sent", providerEmailId });
            deliveryStatus = "sent";
            } catch {
              // Resend confirmed the request; retain an indeterminate state if persistence failed.
              deliveryStatus = "sending";
            }
          }
        }
      }

      return {
        existing: record.existing,
        report: {
          id: record.reportId,
          url: publicReportUrl(record.reportId, publicApiUrl),
          createdAt: record.createdAt,
          summary,
          pricingVersion: PRICING_VERSION,
          assumptions: assumptionsSnapshot,
        },
        email: { status: deliveryStatus },
      };
    },

    async getPublic(reportId: string) {
      return repository.getPublicReport(reportId);
    },
  };
}

const apiBase = env.PUBLIC_API_URL || `http://localhost:${env.PORT}/api/v1`;
const resendKey = env.RESEND_API_KEY?.trim() ?? "";
const fromEmail = env.RESEND_FROM_EMAIL?.trim() ?? "";
const mailer = resendKey.startsWith("re_") && resendKey.length > 10 && fromEmail
  && z.string().email().safeParse(fromEmail).success
  ? createResendReportMailer(resendKey, fromEmail)
  : null;

const unavailableRepository: ReportRepository = {
  async createReportAndLead() { throw new ReportPersistenceError(); },
  async claimEmailDelivery() { throw new ReportPersistenceError(); },
  async finishEmailDelivery() { throw new ReportPersistenceError(); },
  async getPublicReport() { throw new ReportPersistenceError(); },
};

export const reportService = createReportService(
  reportRepository ?? unavailableRepository,
  mailer,
  apiBase
);
