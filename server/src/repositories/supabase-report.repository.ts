import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "../services/supabase-admin.js";
import type { PublicReportSummary } from "../schemas/report.schema.js";
import type { ReportRepository, StoredPublicReport, StoredReportLead } from "../services/report.service.js";

type RpcClient = Pick<SupabaseClient, "rpc">;
type ReportRow = {
  report_id: string;
  lead_id: string;
  created_at: string;
  delivery_status: StoredReportLead["deliveryStatus"];
  existing: boolean;
};

export function createSupabaseReportRepository(client: RpcClient): ReportRepository {
  return {
    async createReportAndLead(input) {
      const { data, error } = await client.rpc("create_tokenwise_report_and_lead_v2", {
        p_fingerprint: input.fingerprint,
        p_email: input.email,
        p_name: input.name ?? null,
        p_company: input.company ?? null,
        p_role: input.role ?? null,
        p_monthly_spend_range: input.monthlySpendRange ?? null,
        p_consent: input.consent,
        p_summary: input.summary,
        p_pricing_version: input.pricingVersion,
        p_assumptions: input.assumptions,
      });
      const row = (Array.isArray(data) ? data[0] : data) as ReportRow | null;
      if (error || !row) throw new Error("REPORT_PERSISTENCE_UNAVAILABLE");
      return {
        reportId: row.report_id,
        leadId: row.lead_id,
        createdAt: row.created_at,
        deliveryStatus: row.delivery_status,
        existing: row.existing,
      };
    },
    async claimEmailDelivery(leadId) {
      const { data, error } = await client.rpc("claim_tokenwise_report_email", { p_lead_id: leadId });
      if (error) throw new Error("REPORT_PERSISTENCE_UNAVAILABLE");
      return data === true;
    },
    async finishEmailDelivery(leadId, result) {
      const { error } = await client.rpc("finish_tokenwise_report_email", {
        p_lead_id: leadId,
        p_status: result.status,
        p_provider_email_id: result.providerEmailId ?? null,
      });
      if (error) throw new Error("REPORT_PERSISTENCE_UNAVAILABLE");
    },
    async getPublicReport(reportId) {
      if (!("from" in client)) throw new Error("REPORT_PERSISTENCE_UNAVAILABLE");
      const queryClient = client as SupabaseClient;
      const { data, error } = await queryClient
        .from("tokenwise_public_reports")
        .select("id,created_at,summary,pricing_version,assumptions")
        .eq("id", reportId)
        .maybeSingle();
      if (error) throw new Error("REPORT_PERSISTENCE_UNAVAILABLE");
      if (!data) return null;
      return {
        reportId: data.id as string,
        createdAt: data.created_at as string,
        summary: data.summary as PublicReportSummary,
        pricingVersion: data.pricing_version as string,
        assumptions: data.assumptions as string[],
      } satisfies StoredPublicReport;
    },
  };
}

export const reportRepository = supabaseAdmin ? createSupabaseReportRepository(supabaseAdmin) : null;
