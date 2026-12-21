import type { StoredPublicReport } from "./report.service.js";

export function publicReportUrl(reportId: string, publicApiUrl: string) {
  const apiUrl = new URL(publicApiUrl);
  return new URL(`/public/reports/${encodeURIComponent(reportId)}`, apiUrl.origin).toString();
}

export function publicReportImageUrl(publicApiUrl: string) {
  const apiUrl = new URL(publicApiUrl);
  return new URL("/public/reports/report-preview.svg", apiUrl.origin).toString();
}

export function reportAppUrl(reportId: string, clientUrl: string) {
  return new URL(`/report/${encodeURIComponent(reportId)}`, clientUrl).toString();
}

export function reportShareUrls(reportUrl: string) {
  const encoded = encodeURIComponent(reportUrl);
  return {
    linkedIn: `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`,
    x: `https://twitter.com/intent/tweet?url=${encoded}`,
  };
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
}

function money(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

export function renderPublicReportHtml(report: StoredPublicReport, publicApiUrl: string, clientUrl: string) {
  const url = publicReportUrl(report.reportId, publicApiUrl);
  const imageUrl = publicReportImageUrl(publicApiUrl);
  const appUrl = reportAppUrl(report.reportId, clientUrl);
  const { summary } = report;
  const title = "LLM Cost Optimization Report | TokenWise";
  const description = summary.pricingAvailableForAll
    ? "A TokenWise estimate of monthly LLM costs and potential savings. Estimates are not guaranteed provider billing reductions."
    : "A TokenWise LLM cost estimate with incomplete pricing coverage. Savings are unavailable where model pricing could not be verified.";
  const costLabel = summary.pricingAvailableForAll ? "Estimated current monthly cost" : "Current monthly cost for priced workloads";
  const savings = summary.estimatedMonthlySavingsUsd;
  const savingsMarkup = savings === null
    ? `<p class="muted">Savings could not be estimated for all workloads because pricing is unavailable for ${summary.unpricedWorkloads} workload(s).</p>`
    : `<section class="card"><span>Estimated monthly savings</span><strong>${escapeHtml(money(savings))}</strong><span>Estimated annual savings: ${escapeHtml(money(savings * 12))}</span><div class="meter" role="img" aria-label="Estimated savings ${summary.estimatedSavingsPercent ?? 0} percent"><div style="width:${Math.max(0, Math.min(100, summary.estimatedSavingsPercent ?? 0))}%"></div></div></section>`;
  const assumptions = report.assumptions.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const created = new Date(report.createdAt);
  const date = Number.isNaN(created.getTime()) ? "Date unavailable" : escapeHtml(new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(created));
  const links = reportShareUrls(url);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="TokenWise"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${escapeHtml(url)}"><meta property="og:image" content="${escapeHtml(imageUrl)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${escapeHtml(imageUrl)}">
<style>
:root{font-family:Inter,ui-sans-serif,system-ui,sans-serif;color:#172033;background:#f7f8fc;font-synthesis:none}*{box-sizing:border-box}body{margin:0;min-width:320px}.wrap{max-width:1000px;margin:auto;padding:32px 22px}.brand{display:inline-flex;align-items:center;gap:10px;color:#172033;text-decoration:none;font-weight:750}.mark{width:34px;height:34px;display:grid;place-items:center;background:#c5f36a;border-radius:10px}h1{font-size:clamp(30px,5vw,48px);letter-spacing:-1.5px;margin:38px 0 8px}.muted{color:#697487;line-height:1.65}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:25px 0}.card{display:flex;flex-direction:column;gap:9px;background:white;border:1px solid #e5e8ef;border-radius:14px;padding:22px}.card span{color:#697487;font-size:13px}.card strong{font-size:clamp(24px,4vw,34px)}.meter{height:9px;background:#e9edf2;border-radius:9px;overflow:hidden;margin-top:5px}.meter div{height:100%;background:#83ad3f}.notice{padding:16px 18px;background:#f3f8e9;border:1px solid #dce9c5;border-radius:12px;line-height:1.6}.actions{display:flex;flex-wrap:wrap;gap:12px;margin:24px 0}.actions a{color:#344c17;padding:10px 14px;border:1px solid #cbd7b6;border-radius:8px;text-decoration:none;background:white}.assumptions{line-height:1.7;color:#596476;padding-left:21px}.cta{display:inline-block;background:#c5f36a;border-radius:9px;padding:12px 17px;color:#1d2a12;font-weight:700;text-decoration:none}footer{margin-top:40px;padding-top:20px;border-top:1px solid #e3e6ed;color:#777f8e;font-size:13px}@media(max-width:500px){.wrap{padding:22px 16px}.card{padding:18px}}
</style></head><body><main class="wrap"><a class="brand" href="${escapeHtml(clientUrl)}"><span class="mark" aria-hidden="true">T</span>TokenWise</a>
<h1>LLM Cost Optimization Report</h1><p class="muted">Created ${date} · Pricing catalog ${escapeHtml(report.pricingVersion)}</p>
<div class="grid"><section class="card"><span>${costLabel}</span><strong>${escapeHtml(money(summary.pricedWorkloadCurrentMonthlyCostUsd))}</strong><span>${summary.pricingAvailableForAll ? "Across all workloads" : `Priced subtotal · ${summary.unpricedWorkloads} workload(s) unavailable`}</span></section>${savingsMarkup}</div>
<section class="notice"><strong>Pricing coverage</strong><p>${summary.pricedWorkloads} of ${summary.totalWorkloads} workloads have verified prices. ${summary.unpricedWorkloads > 0 ? `${summary.unpricedWorkloads} workload(s) are excluded from priced totals.` : "Pricing was available for every workload."}</p><p>These estimates are projections based on the pricing snapshot and stated assumptions. They are not guaranteed provider billing reductions.</p></section>
<h2>Calculation assumptions</h2><ul class="assumptions">${assumptions}</ul>
<nav class="actions" aria-label="Share report"><a href="${escapeHtml(links.linkedIn)}" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a><a href="${escapeHtml(links.x)}" target="_blank" rel="noopener noreferrer">Share on X</a><a href="${escapeHtml(appUrl)}">Open interactive report</a></nav>
<a class="cta" href="${escapeHtml(clientUrl)}">Back to TokenWise optimizer</a><footer>TokenWise · Estimated costs and savings are informational.</footer></main></body></html>`;
}

export function renderReportPreviewSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#f7f8fc"/><rect x="70" y="66" width="52" height="52" rx="14" fill="#c5f36a"/><text x="96" y="102" text-anchor="middle" font-family="Arial,sans-serif" font-size="31" font-weight="700" fill="#172033">T</text><text x="145" y="104" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="#172033">TokenWise</text><text x="70" y="275" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#172033">LLM Cost Optimization</text><text x="70" y="345" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#172033">Report</text><text x="70" y="415" font-family="Arial,sans-serif" font-size="25" fill="#697487">Understand monthly cost and potential savings</text><rect x="70" y="490" width="225" height="12" rx="6" fill="#c5f36a"/></svg>`;
}
