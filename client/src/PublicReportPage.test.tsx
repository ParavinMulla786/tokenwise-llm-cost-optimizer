// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PublicReportPage from "./PublicReportPage";
import { apiClient } from "./api-client";
import { copyReportUrl, reportSharingLinks, setOptimizerMetadata, setReportMetadata } from "./report-utils";

const reportId = "11111111-1111-4111-8111-111111111111";
const report = {
  reportId,
  createdAt: "2026-12-20T00:00:00.000Z",
  pricingVersion: "2026-12-20",
  assumptions: ["Pricing catalog estimates are applied."],
  summary: {
    currency: "USD" as const,
    totalWorkloads: 1,
    pricedWorkloads: 1,
    unpricedWorkloads: 0,
    pricingAvailableForAll: true,
    pricedWorkloadCurrentMonthlyCostUsd: 10,
    estimatedOptimizedMonthlyCostUsd: 8,
    estimatedMonthlySavingsUsd: 2,
    estimatedSavingsPercent: 20,
  },
};

let root: Root;
let container: HTMLDivElement;

function renderAt(path: string) {
  act(() => root.unmount());
  root = createRoot(container);
  act(() => {
    root.render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Routes, null,
      createElement(Route, { path: "/report/:reportId", element: createElement(PublicReportPage) }),
    )));
  });
}

async function settleEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
});

describe("public report page", () => {
  it("shows loading then renders a successful public report", async () => {
    const responseWithPrivateFields = { ...report, email: "private@example.test", name: "Private Name", company: "Private Company", workloadDescription: "Private workload" };
    vi.spyOn(apiClient, "get").mockResolvedValue({ data: { success: true, report: responseWithPrivateFields } } as never);
    renderAt(`/report/${reportId}`);
    expect(container.textContent).toContain("Loading report");
    await settleEffects();
    expect(container.textContent).toContain("LLM Cost Optimization Report");
    expect(container.textContent).toContain("$10.00");
    expect(container.textContent).toContain("$2.00");
    expect(container.textContent).toContain("Estimated annual savings: $24.00");
    expect(container.textContent).toContain("Calculation assumptions");
    expect(container.textContent).not.toContain("private@example.test");
    expect(container.textContent).not.toContain("Private Name");
    expect(container.textContent).not.toContain("Private Company");
    expect(container.textContent).not.toContain("Private workload");
    expect(container.querySelector('[aria-label="Share report"]')).not.toBeNull();
  });

  it("renders not-found and API unavailable states safely", async () => {
    const mockGet = vi.spyOn(apiClient, "get").mockRejectedValueOnce({ response: { status: 404 } }).mockRejectedValueOnce({ response: { status: 503 } });
    renderAt(`/report/${reportId}`);
    await settleEffects();
    expect(container.textContent).toContain("Report not found");
    renderAt(`/report/${reportId}`);
    await settleEffects();
    expect(container.textContent).toContain("Report temporarily unavailable");
    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("stack");
  });

  it("handles invalid report IDs without making an API request", () => {
    const mockGet = vi.spyOn(apiClient, "get");
    renderAt("/report/not-a-uuid");
    expect(container.textContent).toContain("Invalid report link");
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("handles network failure with retry and accessible labels", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValue(new Error("network detail"));
    renderAt(`/report/${reportId}`);
    await settleEffects();
    expect(container.textContent).toContain("Report temporarily unavailable");
    expect(container.querySelector("button")?.textContent).toContain("Retry");
    expect(container.textContent).not.toContain("network detail");
  });
});

describe("report metadata and sharing helpers", () => {
  it("sets canonical, Open Graph, Twitter and absolute preview metadata without private fields", () => {
    const url = `https://api.example.test/public/reports/${reportId}`;
    setReportMetadata(report, url);
    expect(document.title).toContain("TokenWise");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(url);
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe(url);
    const imageUrl = document.querySelector('meta[property="og:image"]')?.getAttribute("content");
    expect(imageUrl).toBeTruthy();
    expect(new URL(imageUrl!).protocol).toMatch(/^https?:$/);
    expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe("summary_large_image");
    expect(document.head.innerHTML).not.toContain("person@example.com");
  });

  it("restores optimizer metadata and removes report-specific metadata", () => {
    setReportMetadata(report, `https://api.example.test/public/reports/${reportId}`);
    setOptimizerMetadata();
    expect(document.title).toContain("TokenWise");
    expect(document.querySelector<HTMLMetaElement>('meta[property="og:type"]')?.content).toBe("website");
    expect(document.querySelector("link[rel=canonical]")).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();
    expect(document.querySelector('meta[property="og:image"]')).toBeNull();
  });

  it("uses only the public URL in LinkedIn and X share URLs", () => {
    const url = `https://api.example.test/public/reports/${reportId}`;
    const links = reportSharingLinks(url);
    expect([...new URL(links.linkedIn).searchParams.keys()]).toEqual(["url"]);
    expect(new URL(links.linkedIn).searchParams.get("url")).toBe(url);
    expect([...new URL(links.x).searchParams.keys()]).toEqual(["url"]);
    expect(new URL(links.x).searchParams.get("url")).toBe(url);
  });

  it("copies through clipboard or calls the fallback when clipboard fails", async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
    const fallback = vi.fn().mockReturnValue(true);
    expect(await copyReportUrl("https://example.test/r", clipboard, fallback)).toBe(true);
    expect(clipboard.writeText).toHaveBeenCalledWith("https://example.test/r");
    expect(fallback).not.toHaveBeenCalled();
    clipboard.writeText.mockRejectedValueOnce(new Error("permission"));
    expect(await copyReportUrl("https://example.test/r", clipboard, fallback)).toBe(true);
    expect(fallback).toHaveBeenCalledWith("https://example.test/r");
    expect(await copyReportUrl("https://example.test/r", undefined, () => { throw new Error("copy unavailable"); })).toBe(false);
  });
});
