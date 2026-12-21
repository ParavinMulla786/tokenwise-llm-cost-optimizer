type PublicReportMetadata = {
  summary: { pricingAvailableForAll: boolean };
};

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1";
const OPTIMIZER_TITLE = "TokenWise | LLM Cost Optimizer";
const OPTIMIZER_DESCRIPTION = "Estimate LLM costs and explore potential savings with TokenWise. Cost and savings estimates are informational.";

export function publicReportUrl(reportId: string) {
  return new URL(`/public/reports/${encodeURIComponent(reportId)}`, new URL(API_URL).origin).toString();
}

export function reportSharingLinks(reportUrl: string) {
  const encodedUrl = encodeURIComponent(reportUrl);
  return {
    linkedIn: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    x: `https://twitter.com/intent/tweet?url=${encodedUrl}`,
  };
}

export async function copyReportUrl(
  reportUrl: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined,
  fallback: (value: string) => boolean,
) {
  try {
    if (clipboard) {
      await clipboard.writeText(reportUrl);
      return true;
    }
  } catch {
    // Clipboard permission may be unavailable; use the supplied browser fallback.
  }
  try {
    return fallback(reportUrl);
  } catch {
    return false;
  }
}

export function setReportMetadata(report: PublicReportMetadata, reportUrl: string) {
  const title = "LLM Cost Optimization Report | TokenWise";
  const description = report.summary.pricingAvailableForAll
    ? "A TokenWise estimate of monthly LLM costs and potential savings. Estimates are not guaranteed provider billing reductions."
    : "A TokenWise LLM cost estimate with incomplete pricing coverage. Savings are unavailable where model pricing could not be verified.";
  document.title = title;
  const imageUrl = new URL("/public/reports/report-preview.svg", new URL(API_URL).origin).toString();
  const values: Record<string, string> = {
    description,
    "og:title": title,
    "og:description": description,
    "og:type": "website",
    "og:url": reportUrl,
    "og:image": imageUrl,
    "twitter:card": "summary_large_image",
    "twitter:title": title,
    "twitter:description": description,
    "twitter:image": imageUrl,
  };
  for (const [key, value] of Object.entries(values)) {
    const property = key.startsWith("og:");
    let element = document.head.querySelector<HTMLMetaElement>(property ? `meta[property="${key}"]` : `meta[name="${key}"]`);
    if (!element) {
      element = document.createElement("meta");
      element.setAttribute(property ? "property" : "name", key);
      document.head.append(element);
    }
    element.content = value;
  }
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.append(canonical);
  }
  canonical.href = reportUrl;
}

export function setOptimizerMetadata() {
  document.title = OPTIMIZER_TITLE;
  const values: Record<string, string> = {
    description: OPTIMIZER_DESCRIPTION,
    "og:title": OPTIMIZER_TITLE,
    "og:description": "Estimate LLM costs and explore potential savings with TokenWise.",
    "og:type": "website",
    "twitter:card": "summary_large_image",
  };
  for (const [key, value] of Object.entries(values)) {
    const property = key.startsWith("og:");
    let element = document.head.querySelector<HTMLMetaElement>(property ? `meta[property="${key}"]` : `meta[name="${key}"]`);
    if (!element) {
      element = document.createElement("meta");
      element.setAttribute(property ? "property" : "name", key);
      document.head.append(element);
    }
    element.content = value;
  }
  document.head.querySelectorAll('link[rel="canonical"], meta[property="og:url"], meta[property="og:image"], meta[name="twitter:title"], meta[name="twitter:description"], meta[name="twitter:image"]').forEach((element) => element.remove());
}
