import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient } from "./api-client";
import { copyReportUrl, publicReportUrl, reportSharingLinks, setReportMetadata } from "./report-utils";

type PublicReport = {
  reportId: string;
  createdAt: string;
  summary: {
    currency: "USD";
    totalWorkloads: number;
    pricedWorkloads: number;
    unpricedWorkloads: number;
    pricingAvailableForAll: boolean;
    pricedWorkloadCurrentMonthlyCostUsd: number;
    estimatedOptimizedMonthlyCostUsd: number | null;
    estimatedMonthlySavingsUsd: number | null;
    estimatedSavingsPercent: number | null;
  };
  pricingVersion: string;
  assumptions: string[];
};

function isPublicReport(value: unknown): value is PublicReport {
  if (!value || typeof value !== "object") return false;
  const report = value as Record<string, unknown>;
  const summary = report.summary;
  if (!summary || typeof summary !== "object") return false;
  const fields = summary as Record<string, unknown>;
  const finiteNonnegative = (field: unknown) => field === null || (typeof field === "number" && Number.isFinite(field) && field >= 0);
  const finitePositive = (field: unknown) => typeof field === "number" && Number.isFinite(field) && field >= 0;
  return typeof report.reportId === "string" && typeof report.createdAt === "string" &&
    typeof report.pricingVersion === "string" && Array.isArray(report.assumptions) && report.assumptions.every((item) => typeof item === "string") &&
    fields.currency === "USD" && ["totalWorkloads", "pricedWorkloads", "unpricedWorkloads"].every((key) => typeof fields[key] === "number" && Number.isInteger(fields[key]) && (fields[key] as number) >= 0) &&
    typeof fields.pricingAvailableForAll === "boolean" && finitePositive(fields.pricedWorkloadCurrentMonthlyCostUsd) &&
    finiteNonnegative(fields.estimatedOptimizedMonthlyCostUsd) && finiteNonnegative(fields.estimatedMonthlySavingsUsd) && finiteNonnegative(fields.estimatedSavingsPercent);
}

type LoadState = "loading" | "ready" | "not-found" | "unavailable" | "invalid";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

function reportDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(parsed);
}

export default function PublicReportPage() {
  const { reportId = "" } = useParams();
  const [state, setState] = useState<LoadState>(UUID_PATTERN.test(reportId) ? "loading" : "invalid");
  const [stateReportId, setStateReportId] = useState(reportId);
  const [report, setReport] = useState<PublicReport | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const reportUrl = useMemo(() => UUID_PATTERN.test(reportId) ? publicReportUrl(reportId) : "", [reportId]);

  useEffect(() => {
    if (!UUID_PATTERN.test(reportId)) {
      return;
    }
    const controller = new AbortController();
    apiClient.get<{ success?: boolean; report?: PublicReport }>(`/reports/${encodeURIComponent(reportId)}`, { signal: controller.signal })
      .then(({ data }) => {
        if (!data.success || !isPublicReport(data.report) || data.report.reportId !== reportId) return { kind: "unavailable" as const };
        return { kind: "ready" as const, report: data.report };
      })
      .then((result) => {
        setStateReportId(reportId);
        if (result.kind === "ready") {
          setReport(result.report);
          setState("ready");
        } else setState(result.kind);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setStateReportId(reportId);
          const status = typeof error === "object" && error !== null && "response" in error
            ? (error as { response?: { status?: number } }).response?.status
            : undefined;
          setState(status === 404 ? "not-found" : "unavailable");
        }
      });
    return () => controller.abort();
  }, [reportId]);

  useEffect(() => {
    if (report) setReportMetadata(report, reportUrl);
  }, [report, reportUrl]);

  const copyLink = async () => {
    setCopyError("");
    const succeeded = await copyReportUrl(reportUrl, navigator.clipboard, (value) => {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      const copiedValue = document.execCommand("copy");
      input.remove();
      return copiedValue;
    });
    setCopied(succeeded);
    if (!succeeded) setCopyError("Copy is unavailable. Select and copy the report link from your browser address bar.");
  };

  const share = async () => {
    setCopyError("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "TokenWise LLM Cost Optimization Report", url: reportUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyLink();
  };

  const sharingLinks = reportSharingLinks(reportUrl);

  const visibleState: LoadState = !UUID_PATTERN.test(reportId)
    ? "invalid"
    : stateReportId !== reportId ? "loading" : state;
  if (visibleState !== "ready" || !report) {
    const messages: Record<Exclude<LoadState, "ready">, { title: string; text: string }> = {
      loading: { title: "Loading report", text: "Retrieving the public report summary…" },
      invalid: { title: "Invalid report link", text: "This report link is not valid. Return to TokenWise to create a new report." },
      "not-found": { title: "Report not found", text: "This report may have expired or the link may be incorrect." },
      unavailable: { title: "Report temporarily unavailable", text: "We could not retrieve this report. Check your connection and try again." },
    };
    const messageState: Exclude<LoadState, "ready"> = visibleState === "ready" ? "unavailable" : visibleState;
    const message = messages[messageState];
    return <main className="public-report-shell"><a className="report-brand" href="/">TokenWise</a><section className="report-card" aria-live="polite"><h1>{message.title}</h1><p>{message.text}</p>{visibleState === "unavailable" && <button type="button" className="report-button" onClick={() => window.location.reload()}>Retry</button>}<p><Link to="/">Back to optimizer</Link></p></section></main>;
  }

  const { summary } = report;
  const sharePercent = summary.estimatedSavingsPercent;
  return (
    <main className="public-report-shell">
      <header className="report-topbar"><a className="report-brand" href="/">TokenWise</a><Link className="report-button" to="/">Open optimizer</Link></header>
      <article className="public-report-content">
        <p className="report-eyebrow">PUBLIC COST ESTIMATE · {reportDate(report.createdAt)}</p>
        <h1>LLM Cost Optimization Report</h1>
        <p className="report-subtitle">Aggregate estimates from the TokenWise pricing catalog. No private workload details are included.</p>
        <div className="report-summary-grid">
          <section className="report-card"><span>{summary.pricingAvailableForAll ? "Estimated current monthly cost" : "Current monthly cost for priced workloads"}</span><strong>{formatMoney(summary.pricedWorkloadCurrentMonthlyCostUsd)}</strong><small>{summary.pricedWorkloads} of {summary.totalWorkloads} workloads priced</small></section>
          <section className="report-card"><span>Estimated optimized monthly cost</span><strong>{summary.estimatedOptimizedMonthlyCostUsd === null ? "Unavailable" : formatMoney(summary.estimatedOptimizedMonthlyCostUsd)}</strong><small>{summary.pricingAvailableForAll ? "Projection using supported estimates" : "Full estimate unavailable with partial pricing"}</small></section>
          <section className="report-card"><span>Estimated monthly savings</span><strong>{summary.estimatedMonthlySavingsUsd === null ? "Unavailable" : formatMoney(summary.estimatedMonthlySavingsUsd)}</strong><small>{summary.estimatedMonthlySavingsUsd === null ? "Unknown prices are excluded" : `Estimated annual savings: ${formatMoney(summary.estimatedMonthlySavingsUsd * 12)}`}</small></section>
        </div>
        {summary.estimatedMonthlySavingsUsd !== null && <section className="report-card report-savings-card"><div className="report-savings-heading"><div><span>Estimated savings rate</span><strong>{(sharePercent ?? 0).toFixed(1)}%</strong></div><span>Projection only</span></div><div className="report-meter" role="img" aria-label={`Estimated savings rate ${(sharePercent ?? 0).toFixed(1)} percent`}><div style={{ width: `${Math.max(0, Math.min(100, sharePercent ?? 0))}%` }} /></div></section>}
        <section className="report-notice"><strong>Pricing coverage</strong><p>{summary.pricingAvailableForAll ? "Verified catalog pricing was available for every workload." : `${summary.unpricedWorkloads} workload(s) have unavailable pricing. They are excluded from priced totals, and complete savings cannot be estimated.`}</p><p>These values are projections based on the saved pricing snapshot and assumptions. They are not guaranteed provider billing reductions.</p></section>
        <section className="report-card report-assumptions"><h2>Calculation assumptions</h2><ul>{report.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul><p>Per-workload optimization details are not part of this public aggregate report.</p><small>Pricing catalog version: {report.pricingVersion}</small></section>
        <section className="report-share" aria-label="Share report"><h2>Share this report</h2><div className="report-share-actions"><button type="button" className="report-button" onClick={copyLink}>Copy report link</button><button type="button" className="report-button report-button-secondary" onClick={share}>Share</button><a className="report-button report-button-secondary" href={sharingLinks.linkedIn} target="_blank" rel="noopener noreferrer">LinkedIn</a><a className="report-button report-button-secondary" href={sharingLinks.x} target="_blank" rel="noopener noreferrer">X</a></div>{copied && <p role="status">Report link copied.</p>}{copyError && <p role="alert">{copyError}</p>}</section>
        <div className="report-footer-cta"><Link className="report-button" to="/">Create a report with TokenWise</Link></div>
      </article>
      <footer className="public-report-footer">TokenWise · Cost and savings estimates are informational.</footer>
    </main>
  );
}
