// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { apiClient } from "./api-client";

const key = "tokenwise-workloads";
const workloads = [{ id: 1, provider: "OpenAI", model: "GPT-4o", requests: 10_000, inputTokens: 1000, outputTokens: 500, taskType: "General", qualityRequirement: "Balanced", repeatedPrefixPercent: 0, batchEligibilityPercent: 0 }];
const optimized = {
  success: true,
  currency: "USD",
  currentCost: { totalMonthlyCost: 70, pricingAvailable: true, pricedWorkloads: 1, unpricedWorkloads: 0, pricingCoverage: { priced: 1, unpriced: 0 }, results: [] },
  results: [{ workloadId: 1, originalModel: "Claude Sonnet 5.5", originalProvider: "Anthropic", selectedModel: "Claude Sonnet 5.5", selectedProvider: "Anthropic", currentMonthlyCost: 70, selectedMonthlyCost: 70, modelSelectionSavings: 0, cachingSavings: 9.4988, batchSavings: 9.07518, capacitySavings: 0, finalMonthlyCost: 51.42602, totalSavings: 18.57398, savingsPercentage: 26.53, pricingAvailable: true, optimizations: { modelSelection: "No verified alternative models meet the task and quality requirements.", caching: "Estimate uses verified catalog pricing.", batch: "Estimated 50% batch reduction applied to eligible requests.", routing: "Routing not applied because verified routing candidates have not been supplied.", capacity: "The hypothetical Meterline capacity offer is not applicable." } }],
  summary: { totalWorkloads: 1, pricedWorkloads: 1, unpricedWorkloads: 0, currentMonthlyCost: 70, finalMonthlyCost: 51.42602, totalMonthlySavings: 18.57398, savingsPercentage: 26.53 },
  message: "Workload optimization completed.",
};

let root: Root;
let container: HTMLDivElement;

function render(path = "/optimizer") {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App))));
}

function button(name: string) {
  const match = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(name) || item.getAttribute("aria-label")?.includes(name));
  if (!match) throw new Error(`Button not found: ${name}`);
  return match;
}

function field(name: string) {
  const label = [...container.querySelectorAll("label")].find((item) => item.textContent?.includes(name));
  const control = label?.querySelector("input, select, textarea") as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
  if (!control) throw new Error(`Field not found: ${name}`);
  return control;
}

function change(name: string, value: string) {
  const control = field(name);
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")?.set;
    setter?.call(control, value);
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function flush() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  vi.spyOn(apiClient, "post");
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
});

describe("optimizer workload and calculation interactions", () => {
  it("adds and removes workloads and persists edits to localStorage", async () => {
    render();
    act(() => button("Add another workload").click());
    expect(container.textContent).toContain("2 workload(s)");
    act(() => button("Remove workload 2").click());
    expect(container.textContent).toContain("1 workload(s)");
    change("Monthly requests", "25000");
    await flush();
    expect(JSON.parse(localStorage.getItem(key) ?? "[]")[0].requests).toBe(25000);
    act(() => button("Save workloads").click());
    expect(container.textContent).toContain("Workloads saved in this browser.");
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(createElement(MemoryRouter, { initialEntries: ["/optimizer"] }, createElement(App))));
    expect(field("Monthly requests").value).toBe("25000");
  });

  it("edits provider, model, usage, task, quality, and both percentage fields", async () => {
    render();
    change("Provider", "Gemini");
    change("Model", "Other / Unknown");
    change("Monthly requests", "1200");
    change("Input tokens", "300");
    change("Output tokens", "200");
    change("Task type", "Coding");
    change("Quality requirement", "High-quality");
    change("Repeated prefix", "12.5");
    change("Batch eligibility", "27.5");
    await flush();
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]")[0];
    expect(saved).toMatchObject({ provider: "Gemini", model: "Other / Unknown", requests: 1200, inputTokens: 300, outputTokens: 200, taskType: "Coding", qualityRequirement: "High-quality", repeatedPrefixPercent: 12.5, batchEligibilityPercent: 27.5 });
  });

  it("caps workload count at 20 and safely recovers from malformed saved data", () => {
    localStorage.setItem(key, "not-json");
    render();
    expect(container.textContent).toContain("1 workload(s)");
    const twenty = Array.from({ length: 20 }, (_, index) => ({ ...workloads[0], id: index + 1 }));
    act(() => localStorage.setItem(key, JSON.stringify(twenty)));
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(createElement(MemoryRouter, { initialEntries: ["/optimizer"] }, createElement(App))));
    expect(container.textContent).toContain("20 workload(s)");
    expect(button("Add another workload").disabled).toBe(true);
  });

  describe("landing page", () => {
    it("renders factual product sections and links to the optimizer", () => {
      render("/");
      expect(container.textContent).toContain("Optimize your AI costs.");
      expect(container.textContent).toContain("How it works");
      expect(container.textContent).toContain("Google Gemini");
      expect(container.textContent).toContain("No login.");
      expect(container.querySelector('a[href="/optimizer"]')).not.toBeNull();
    });
  });

  it("shows field-level numeric errors and accepts decimal percentages", () => {
    render();
    change("Monthly requests", "-2");
    expect(container.textContent).toContain("Enter a whole number from 0 to 1 billion.");
    change("Monthly requests", "120");
    change("Repeated prefix", "12.5");
    expect(field("Monthly requests").getAttribute("aria-invalid")).toBe("false");
    expect(field("Repeated prefix").value).toBe("12.5");
  });

  it("blocks calculation when a required usage field is empty instead of sending it as zero", async () => {
    render();
    change("Monthly requests", "");
    act(() => button("Calculate & Optimize").click());
    expect(container.textContent).toContain("Enter valid values");
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("offers only catalogued model choices for each provider and labels Gemini clearly", () => {
    render();
    change("Provider", "Anthropic");
    expect(field("Model").value).toBe("Claude Sonnet 5.5");
    change("Provider", "Gemini");
    expect([...field("Model").querySelectorAll("option")].map((option) => option.value)).toEqual(["Other / Unknown"]);
    expect([...field("Provider").querySelectorAll("option")].map((option) => option.textContent)).toContain("Google Gemini");
    for (const provider of ["OpenAI", "Anthropic", "Gemini", "Mistral", "DeepSeek", "Groq", "Together"]) {
      change("Provider", provider);
      expect([...field("Model").querySelectorAll("option")].every((option) => option.value === "Other / Unknown" || ["GPT-4o", "Claude Sonnet 5.5", "Mistral Small 4"].includes(option.value))).toBe(true);
    }
  });

  it("posts the real calculation request and renders returned costs and explanations", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    expect(apiClient.post).toHaveBeenCalledWith("/costs/optimize", { workloads: expect.any(Array) });
    await flush();
    expect(container.textContent).toContain("$70.00");
    expect(container.textContent).toContain("$51.43");
    expect(container.textContent).toContain("$222.89");
    expect(container.textContent).toContain("Prompt caching");
    expect(container.textContent).toContain("Routing · not applied");
  });

  it("shows API network failures without fabricating results", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce({ isAxiosError: true, code: "ERR_NETWORK" });
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Could not reach the TokenWise API");
    expect(container.textContent).not.toContain("Optimization results");
  });

  it("prevents duplicate calculation requests and drops a result made stale by editing", async () => {
    let resolveRequest!: (value: unknown) => void;
    vi.mocked(apiClient.post).mockImplementationOnce(() => new Promise((resolve) => { resolveRequest = resolve; }) as never);
    render();
    const calculate = button("Calculate & Optimize");
    act(() => calculate.click());
    act(() => calculate.click());
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    change("Monthly requests", "12000");
    await act(async () => { resolveRequest({ data: optimized }); await Promise.resolve(); });
    await flush();
    expect(container.textContent).not.toContain("Optimization results");
  });

  it("shows an honest zero-savings state from a zero-savings response", async () => {
    const zero = { ...optimized, summary: { ...optimized.summary, currentMonthlyCost: 75, finalMonthlyCost: 75, totalMonthlySavings: 0, savingsPercentage: 0 }, currentCost: { ...optimized.currentCost, totalMonthlyCost: 75 }, results: [{ ...optimized.results[0], originalModel: "GPT-4o", originalProvider: "OpenAI", selectedModel: "GPT-4o", selectedProvider: "OpenAI", currentMonthlyCost: 75, selectedMonthlyCost: 75, finalMonthlyCost: 75, modelSelectionSavings: 0, cachingSavings: 0, batchSavings: 0, capacitySavings: 0, totalSavings: 0, savingsPercentage: 0 }] };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: zero } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.textContent).toContain("No verified cost reduction was identified");
    expect(container.textContent).toContain("below $50 per month");
  });

  it("renders contribution amounts from backend values and separates hypothetical capacity", async () => {
    const response = structuredClone(optimized);
    response.results[0].modelSelectionSavings = 4;
    response.results[0].cachingSavings = 3;
    response.results[0].batchSavings = 2;
    response.results[0].capacitySavings = 1;
    response.results[0].totalSavings = 10;
    response.results[0].finalMonthlyCost = 60;
    response.summary.totalMonthlySavings = 10;
    response.summary.finalMonthlyCost = 60;
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: response } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.textContent).toContain("Model downgrade$4.00");
    expect(container.textContent).toContain("Prompt caching$3.00");
    expect(container.textContent).toContain("Batch pricing$2.00");
    expect(container.textContent).toContain("Routing$0.00");
    expect(container.textContent).toContain("Committed capacity$1.00");
    expect(container.textContent).toContain("hypothetical Meterline capacity offer");
    expect(container.textContent).toContain("hypothetical Meterline capacity offer");
    expect(container.textContent).toContain("Estimated savings are below $50");
  });

  it("does not fabricate contributions when pricing data is unavailable", async () => {
    const response = structuredClone(optimized);
    response.results[0].pricingAvailable = false;
    response.results[0].modelSelectionSavings = 0;
    response.results[0].cachingSavings = 0;
    response.results[0].batchSavings = 0;
    response.results[0].capacitySavings = 0;
    response.summary.pricedWorkloads = 0;
    response.summary.unpricedWorkloads = 1;
    response.summary.totalMonthlySavings = 0;
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: response } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.textContent).toContain("Cost comparison unavailable");
    expect(container.textContent).not.toContain("Savings contributions");
    expect(container.textContent).toContain("Pricing unavailable for this workload.");
  });

  it("does not display zero prices or savings for an unpriced model", async () => {
    const unknown = { ...optimized, currentCost: { ...optimized.currentCost, totalMonthlyCost: 0 }, summary: { ...optimized.summary, pricedWorkloads: 0, unpricedWorkloads: 1, currentMonthlyCost: 0, finalMonthlyCost: 0, totalMonthlySavings: 0, savingsPercentage: 0 }, results: [{ ...optimized.results[0], originalModel: "Other / Unknown", selectedModel: "Other / Unknown", currentMonthlyCost: null, selectedMonthlyCost: null, finalMonthlyCost: null, totalSavings: 0, savingsPercentage: 0, pricingAvailable: false, optimizations: { modelSelection: "Unavailable because complete pricing is missing.", caching: "Unavailable because complete pricing is missing.", batch: "Unavailable because complete pricing is missing.", routing: "No verified routing candidates supplied.", capacity: "Not applied." } }] };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: unknown } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.textContent).toContain("Cost comparison unavailable");
    expect(container.textContent).toContain("Pricing unavailable for this workload");
    expect(container.textContent).toContain("Savings: Unavailable");
    expect(container.textContent).not.toContain("$0.00");
  });

  it("clears calculated results when provider or other inputs change", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    expect(container.textContent).toContain("Optimization results");
    change("Provider", "Anthropic");
    expect(container.textContent).not.toContain("Optimization results");
    expect(field("Model").value).toBe("Claude Sonnet 5.5");
  });
});

describe("AI intake and report submission", () => {
  it("preserves unknown AI fields, lets the user complete them, then adds the reviewed workload", async () => {
    const draft = {
      provider: { value: "OpenAI", provenance: "provided", explanation: "Named in request." },
      model: { value: "GPT-4o", provenance: "provided", explanation: "Named in request." },
      requests: { value: 100, provenance: "provided", explanation: "Explicit count." },
      inputTokens: { value: null, provenance: "unknown", explanation: "Not specified." },
      outputTokens: { value: 50, provenance: "provided", explanation: "Explicit count." },
      taskType: { value: "Coding", provenance: "inferred", explanation: "Coding work." },
      qualityRequirement: { value: "Balanced", provenance: "inferred", explanation: "No preference stated." },
      repeatedPrefixPercent: { value: null, provenance: "unknown", explanation: "Not specified." },
      batchEligibilityPercent: { value: null, provenance: "unknown", explanation: "Not specified." },
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true, draft, simulated: false } } as never);
    render();
    change("Describe your", "We use GPT-4o for a coding assistant workload.");
    act(() => button("Extract with AI").click());
    await flush();
    expect(apiClient.post).toHaveBeenCalledWith("/costs/ai-intake", { description: "We use GPT-4o for a coding assistant workload." });
    expect(container.textContent).toContain("UNKNOWN");
    act(() => button("Confirm & Add to Optimizer").click());
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Input tokens / request");
    change("Input tokens / request", "900");
    change("Repeated prefix (%)", "0");
    change("Batch eligibility (%)", "0");
    act(() => button("Confirm & Add to Optimizer").click());
    expect(container.textContent).toContain("2 workload(s)");
  });

  it("shows storage and rate-limit report errors distinctly", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    vi.mocked(apiClient.post).mockRejectedValueOnce({ isAxiosError: true, response: { status: 503 } });
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    change("Email address", "dev@example.test");
    act(() => (field("consent") as HTMLInputElement).click());
    act(() => button("Email my report").click());
    await flush();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Report storage is unavailable");
    expect(container.textContent).not.toContain("Report saved.");
  });

  it("keeps the public report URL when the backend confirms saved report and email delivery", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true, report: { id: "report-id", url: "http://localhost:5000/public/reports/report-id", createdAt: "2026-12-21T00:00:00.000Z" }, email: { status: "sent" } } } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    change("Email address", "dev@example.test");
    change("Role", "Engineering");
    change("Monthly AI spend", "$10k-$50k");
    act(() => (field("consent") as HTMLInputElement).click());
    act(() => button("Email my report").click());
    await flush();
    expect(vi.mocked(apiClient.post).mock.calls[1]?.[1]).toMatchObject({
      role: "Engineering",
      monthlySpendRange: "$10k-$50k",
      website: "",
    });
    expect(container.textContent).toContain("Report saved.");
    expect(container.textContent).toContain("email provider confirmed delivery submission");
    expect(container.querySelector('a[href="http://localhost:5000/public/reports/report-id"]')).not.toBeNull();
  });

  it.each(["pending", "sending", "failed"] as const)("preserves the public URL when email status is %s", async (status) => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { success: true, report: { id: "report-id", url: "http://localhost:5000/public/reports/report-id", createdAt: "2026-12-21T00:00:00.000Z" }, email: { status } } } as never);
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    change("Email address", "dev@example.test");
    act(() => (field("consent") as HTMLInputElement).click());
    act(() => button("Email my report").click());
    await flush();
    expect(container.querySelector('a[href="http://localhost:5000/public/reports/report-id"]')).not.toBeNull();
    expect(container.textContent).toContain(status === "failed" ? "Email delivery failed or is not configured" : status === "pending" ? "email delivery is pending" : "still being confirmed");
  });

  it("identifies report rate limits without claiming that the report was saved", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: optimized } as never);
    vi.mocked(apiClient.post).mockRejectedValueOnce({ isAxiosError: true, response: { status: 429 } });
    render();
    act(() => button("Calculate & Optimize").click());
    await flush();
    change("Email address", "dev@example.test");
    act(() => (field("consent") as HTMLInputElement).click());
    act(() => button("Email my report").click());
    await flush();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Report request limit reached");
    expect(container.textContent).not.toContain("Report saved.");
  });
});

