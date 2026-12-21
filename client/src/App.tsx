
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronRight, CircleAlert, Menu, Plus, Save, Sparkles, Trash2, X } from "lucide-react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { apiClient, apiErrorMessage, isAxiosError } from "./api-client";
import PublicReportPage from "./PublicReportPage";
import { setOptimizerMetadata } from "./report-utils";
import { isValidWorkloadFieldNumber } from "./workload-validation";
import LandingPage from "./LandingPage";

type Workload = {
  id: number;
  provider: string;
  model: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  taskType: string;
  qualityRequirement: string;
  repeatedPrefixPercent: number;
  batchEligibilityPercent: number;
};

type OptimizationResponse = {
  success: boolean;
  currency: string;
  currentCost: {
    totalMonthlyCost: number;
    pricingAvailable: boolean;
    pricedWorkloads: number;
    unpricedWorkloads: number;
  };
  results: Array<{
    workloadId: number;
    originalModel: string;
    originalProvider?: string;
    selectedModel: string;
    selectedProvider?: string;
    currentMonthlyCost: number | null;
      selectedMonthlyCost: number | null;
    finalMonthlyCost: number | null;
      modelSelectionSavings: number;
      cachingSavings: number;
      batchSavings: number;
      capacitySavings: number;
    totalSavings: number;
    savingsPercentage: number;
    pricingAvailable: boolean;
    optimizations: {
      modelSelection: string;
      caching: string;
      batch: string;
      routing: string;
      capacity: string;
    };
  }>;
  summary: {
    totalWorkloads: number;
    pricedWorkloads: number;
    unpricedWorkloads: number;
    currentMonthlyCost: number;
    finalMonthlyCost: number;
    totalMonthlySavings: number;
    savingsPercentage: number;
  };
  message: string;
};

type ReportSubmissionResponse = {
  success: boolean;
  report: { id: string; url: string; createdAt: string };
  email: { status: "pending" | "sending" | "sent" | "failed" };
};

type AIField = {
  value: string | number | null;
  provenance: "provided" | "inferred" | "unknown";
  explanation: string;
};

type AIIntakeDraft = {
  provider: AIField;
  model: AIField;
  requests: AIField;
  inputTokens: AIField;
  outputTokens: AIField;
  taskType: AIField;
  qualityRequirement: AIField;
  repeatedPrefixPercent: AIField;
  batchEligibilityPercent: AIField;
};

const aiFieldDefinitions: {
  key: keyof AIIntakeDraft;
  label: string;
  numeric: boolean;
}[] = [
  { key: "provider", label: "Provider", numeric: false },
  { key: "model", label: "Model", numeric: false },
  { key: "requests", label: "Monthly requests", numeric: true },
  { key: "inputTokens", label: "Input tokens / request", numeric: true },
  { key: "outputTokens", label: "Output tokens / request", numeric: true },
  { key: "taskType", label: "Task type", numeric: false },
  { key: "qualityRequirement", label: "Quality requirement", numeric: false },
  { key: "repeatedPrefixPercent", label: "Repeated prefix (%)", numeric: true },
  { key: "batchEligibilityPercent", label: "Batch eligibility (%)", numeric: true },
];

const initialWorkload: Workload = {
  id: 1,
  provider: "OpenAI",
  model: "GPT-4o",
  requests: 10000,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "General",
  qualityRequirement: "Balanced",
  repeatedPrefixPercent: 0,
  batchEligibilityPercent: 0,
};

const STORAGE_KEY = "tokenwise-workloads";

const providers = [
  "OpenAI",
  "Anthropic",
  "Gemini",
  "Mistral",
  "DeepSeek",
  "Groq",
  "Together",
];

const modelsByProvider: Record<string, string[]> = {
  OpenAI: ["GPT-4o", "Other / Unknown"],
  Anthropic: ["Claude Sonnet 5.5", "Other / Unknown"],
  Gemini: ["Other / Unknown"],
  Mistral: ["Mistral Small 4", "Other / Unknown"],
  DeepSeek: ["Other / Unknown"],
  Groq: ["Other / Unknown"],
  Together: ["Other / Unknown"],
};

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object";

function isAIIntakeDraft(value: unknown): value is AIIntakeDraft {
  if (!isRecord(value)) return false;
  return aiFieldDefinitions.every(({ key }) => {
    const field = value[key];
    return isRecord(field) &&
      (field.value === null || typeof field.value === "number" || typeof field.value === "string") &&
      ["provided", "inferred", "unknown"].includes(String(field.provenance)) &&
      typeof field.explanation === "string" &&
      (field.value !== null || field.provenance === "unknown") &&
      (field.provenance !== "unknown" || field.value === null) &&
      (!(key === "requests" || key === "inputTokens" || key === "outputTokens") || field.provenance !== "inferred");
  });
}

function isOptimizationResponse(value: unknown): value is OptimizationResponse {
  if (!isRecord(value) || value.success !== true || !isRecord(value.summary) || !Array.isArray(value.results) || !isRecord(value.currentCost) || typeof value.message !== "string") return false;
  const summary = value.summary;
  const summaryKeys = ["totalWorkloads", "pricedWorkloads", "unpricedWorkloads", "currentMonthlyCost", "finalMonthlyCost", "totalMonthlySavings", "savingsPercentage"];
  if (typeof value.currentCost.totalMonthlyCost !== "number" || !summaryKeys.every((key) => typeof summary[key] === "number" && Number.isFinite(summary[key]) && (summary[key] as number) >= 0)) return false;
  const checkedSummary = summary as unknown as OptimizationResponse["summary"];
  return checkedSummary.totalWorkloads === value.results.length && checkedSummary.pricedWorkloads + checkedSummary.unpricedWorkloads === checkedSummary.totalWorkloads &&
    value.results.every((item) => isRecord(item) && typeof item.workloadId === "number" && typeof item.originalModel === "string" && typeof item.selectedModel === "string" && typeof item.pricingAvailable === "boolean" && ["totalSavings", "savingsPercentage", "modelSelectionSavings", "cachingSavings", "batchSavings", "capacitySavings"].every((key) => typeof item[key] === "number" && Number.isFinite(item[key])) && (item.currentMonthlyCost === null || typeof item.currentMonthlyCost === "number") && (item.finalMonthlyCost === null || typeof item.finalMonthlyCost === "number") && isRecord(item.optimizations));
}

function isWorkload(value: unknown): value is Workload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "number" &&
    Number.isInteger(item.id) &&
    providers.includes(item.provider as string) &&
    typeof item.model === "string" && item.model.length >= 1 && item.model.length <= 100 &&
    typeof item.requests === "number" &&
    typeof item.inputTokens === "number" &&
    typeof item.outputTokens === "number" &&
    typeof item.taskType === "string" &&
    ["Cost-optimized", "Balanced", "High-quality"].includes(String(item.qualityRequirement)) &&
    typeof item.repeatedPrefixPercent === "number" &&
    typeof item.batchEligibilityPercent === "number" &&
    Number.isInteger(item.requests) && item.requests >= 0 && item.requests <= 1_000_000_000 &&
    Number.isInteger(item.inputTokens) && item.inputTokens >= 0 && item.inputTokens <= 10_000_000 &&
    Number.isInteger(item.outputTokens) && item.outputTokens >= 0 && item.outputTokens <= 10_000_000 &&
    Number.isFinite(item.repeatedPrefixPercent) && item.repeatedPrefixPercent >= 0 && item.repeatedPrefixPercent <= 100 &&
    Number.isFinite(item.batchEligibilityPercent) && item.batchEligibilityPercent >= 0 && item.batchEligibilityPercent <= 100
  );
}

function nextWorkloadId(items: Workload[]) {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

function loadSavedWorkloads(): Workload[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return [initialWorkload];
    }

    const parsed: unknown = JSON.parse(saved);

    if (
      !Array.isArray(parsed) ||
      parsed.length === 0 ||
      parsed.length > 20 ||
      !parsed.every(isWorkload)
    ) {
      return [initialWorkload];
    }

    return parsed;
  } catch {
    return [initialWorkload];
  }
}

function Dashboard() {
  const [workloads, setWorkloads] = useState<Workload[]>(
    loadSavedWorkloads
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] =
    useState<OptimizationResponse | null>(null);
  const [reportEmail, setReportEmail] = useState("");
  const [reportName, setReportName] = useState("");
  const [reportCompany, setReportCompany] = useState("");
  const [reportRole, setReportRole] = useState("");
  const [reportMonthlySpendRange, setReportMonthlySpendRange] = useState("");
  const [reportWebsite, setReportWebsite] = useState("");
  const [reportConsent, setReportConsent] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportSuccess, setReportSuccess] = useState<ReportSubmissionResponse | null>(null);
  const [savedMessage, setSavedMessage] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const calcRequestId = useRef(0);
  const reportRequestId = useRef(0);

  // AI intake state
  const [aiDescription, setAiDescription] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraft, setAiDraft] = useState<AIIntakeDraft | null>(null);
  const [aiSimulated, setAiSimulated] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileMenuOpen]);

  // Automatically save workloads in browser storage.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(workloads)
      );
    } catch {
      console.warn("Unable to save workloads in browser storage.");
    }
  }, [workloads]);

  useEffect(() => {
    setOptimizerMetadata();
  }, []);

  const updateWorkload = (
    id: number,
    field: keyof Workload,
    value: string | number
  ) => {
    calcRequestId.current += 1;
    reportRequestId.current += 1;
    setLoading(false);
    setReportLoading(false);
    setWorkloads((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );

    setResult(null);
    setError("");
    setReportSuccess(null);
  };

  const submitReport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reportLoading) return;
    setReportLoading(true);
    const requestId = ++reportRequestId.current;
    setReportError("");
    setReportSuccess(null);
    try {
      const { data } = await apiClient.post<ReportSubmissionResponse>("/reports/email", {
          workloads,
          email: reportEmail,
          ...(reportName.trim() ? { name: reportName.trim() } : {}),
          ...(reportCompany.trim() ? { company: reportCompany.trim() } : {}),
          ...(reportRole ? { role: reportRole } : {}),
          ...(reportMonthlySpendRange ? { monthlySpendRange: reportMonthlySpendRange } : {}),
          website: reportWebsite,
          consent: reportConsent,
      });
      if (!data?.success || !data.report?.url || !data.email?.status) throw new Error("The API returned an incomplete report response. Please try again.");
      if (requestId === reportRequestId.current) setReportSuccess(data);
    } catch (submitError) {
      const reportStatus = isAxiosError(submitError) ? submitError.response?.status : undefined;
      if (requestId === reportRequestId.current) setReportError(reportStatus === 503
        ? "Report storage is unavailable. Your details were not submitted. Check the Supabase setup and applied report migration, then retry."
        : reportStatus === 429
          ? "Report request limit reached. Please wait before trying again."
          : apiErrorMessage(submitError, "The report request failed. Please try again."));
    } finally {
      if (requestId === reportRequestId.current) setReportLoading(false);
    }
  };

  const addWorkload = () => {
    if (workloads.length >= 20) {
      setError("You can add a maximum of 20 workloads.");
      return;
    }

    calcRequestId.current += 1;
    reportRequestId.current += 1;
    setReportLoading(false);
    setLoading(false);
    setWorkloads((previous) => [
      ...previous,
      {
        ...initialWorkload,
        id: nextWorkloadId(previous),
      },
    ]);

    setResult(null);
    setError("");
    setReportSuccess(null);
  };

  const removeWorkload = (id: number) => {
    calcRequestId.current += 1;
    reportRequestId.current += 1;
    setReportLoading(false);
    setLoading(false);
    setWorkloads((previous) =>
      previous.filter((item) => item.id !== id)
    );

    setResult(null);
    setError("");
    setReportSuccess(null);
  };

  const saveWorkloads = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(workloads)
      );

      setSavedMessage("Workloads saved in this browser.");
      setError("");
    } catch {
      setError(
        "Unable to save workloads in browser storage."
      );
    }
  };

  // Extract workload information using the backend AI endpoint.
  const extractWithAI = async () => {
    setAiError("");
    setAiDraft(null);
    setAiSimulated(false);

    if (aiDescription.trim().length < 10) {
      setAiError(
        "Please describe your AI workload in at least 10 characters."
      );
      return;
    }

    setAiLoading(true);

    try {
      const { data } = await apiClient.post<unknown>("/costs/ai-intake", { description: aiDescription });

      if (
        !data ||
        typeof data !== "object" ||
        !("success" in data) ||
        data.success !== true ||
        !("draft" in data)
      ) {
        const message =
          data &&
          typeof data === "object" &&
          "message" in data &&
          typeof data.message === "string"
            ? data.message
            : "AI extraction failed. Please use manual entry.";

        throw new Error(message);
      }

      if (!isAIIntakeDraft(data.draft)) throw new Error("The AI service returned invalid workload fields. Please use manual entry.");
      setAiDraft(data.draft);
      setAiSimulated("simulated" in data && data.simulated === true);
    } catch (err) {
      setAiError(`${apiErrorMessage(err, "AI intake is unavailable. Please use manual entry.")} You can still enter your workload manually below.`);
    } finally {
      setAiLoading(false);
    }
  };

  // Update an extracted field after user editing.
  const updateAIField = (
    key: keyof AIIntakeDraft,
    rawValue: string,
    numeric: boolean
  ) => {
    setAiDraft((previous) => {
      if (!previous) {
        return previous;
      }

      const updatedField: AIField = {
        ...previous[key],
        value:
          rawValue === ""
            ? null
            : numeric
              ? Number(rawValue)
              : rawValue,
        provenance: "provided",
        explanation: "Edited or confirmed by user.",
      };

      return {
        ...previous,
        [key]: updatedField,
      };
    });

    setAiError("");
  };

  // Validate and confirm the AI-generated workload.
  const addAIWorkloadToOptimizer = () => {
    if (!aiDraft) {
      return;
    }

    if (workloads.length >= 20) {
      setAiError("You can add a maximum of 20 workloads.");
      return;
    }

    const missingFields = aiFieldDefinitions
      .filter(({ key }) => {
        const value = aiDraft[key].value;
        return value === null || value === "";
      })
      .map(({ label }) => label);

    if (missingFields.length > 0) {
      setAiError(
        `Please complete these fields: ${missingFields.join(", ")}.`
      );
      return;
    }

    const provider = aiDraft.provider.value;
    const model = aiDraft.model.value;
    const taskType = aiDraft.taskType.value;
    const quality = aiDraft.qualityRequirement.value;

    const validTasks = [
      "General",
      "Coding",
      "Customer Support",
      "Summarization",
      "Classification",
      "Reasoning",
    ];

    const validQualities = [
      "Cost-optimized",
      "Balanced",
      "High-quality",
    ];

    if (
      typeof provider !== "string" ||
      !providers.includes(provider) ||
      typeof model !== "string" ||
      model.trim().length < 1 ||
      model.length > 100 ||
      typeof taskType !== "string" ||
      !validTasks.includes(taskType) ||
      typeof quality !== "string" ||
      !validQualities.includes(quality)
    ) {
      setAiError(
        "Please enter valid provider, model, task type, and quality values."
      );
      return;
    }

    const numericFields = [
      {
        key: "requests",
        value: aiDraft.requests.value,
        max: 1_000_000_000,
        integer: true,
        label: "Monthly requests",
      },
      {
        key: "inputTokens",
        value: aiDraft.inputTokens.value,
        max: 10_000_000,
        integer: true,
        label: "Input tokens",
      },
      {
        key: "outputTokens",
        value: aiDraft.outputTokens.value,
        max: 10_000_000,
        integer: true,
        label: "Output tokens",
      },
      {
        key: "repeatedPrefixPercent",
        value: aiDraft.repeatedPrefixPercent.value,
        max: 100,
        integer: false,
        label: "Repeated prefix percentage",
      },
      {
        key: "batchEligibilityPercent",
        value: aiDraft.batchEligibilityPercent.value,
        max: 100,
        integer: false,
        label: "Batch eligibility percentage",
      },
    ];

    for (const field of numericFields) {
      if (
        !isValidWorkloadFieldNumber(field.value, field.max, field.integer)
      ) {
        setAiError(
          `Please enter a valid ${field.label}.`
        );
        return;
      }
    }

    const newWorkload: Workload = {
      id: 0,
      provider,
      model,
      requests: aiDraft.requests.value as number,
      inputTokens: aiDraft.inputTokens.value as number,
      outputTokens: aiDraft.outputTokens.value as number,
      taskType,
      qualityRequirement: quality,
      repeatedPrefixPercent:
        aiDraft.repeatedPrefixPercent.value as number,
      batchEligibilityPercent:
        aiDraft.batchEligibilityPercent.value as number,
    };

    calcRequestId.current += 1;
    reportRequestId.current += 1;
    setLoading(false);
    setReportLoading(false);
    setWorkloads((previous) => [
      ...previous,
      { ...newWorkload, id: nextWorkloadId(previous) },
    ]);

    setAiDraft(null);
    setAiDescription("");
    setAiError("");
    setResult(null);
    setError("");
    setReportSuccess(null);

    document
      .getElementById("workloads-section")
      ?.scrollIntoView?.({
        behavior: "smooth",
      });
  };

  const analyzeWorkloads = async () => {
    if (loading) return;
    setError("");
    setResult(null);
    setReportSuccess(null);

    if (workloads.length === 0) {
      setError("Please add at least one workload.");
      return;
    }

    if (workloads.length > 20) {
      setError("You can add a maximum of 20 workloads.");
      return;
    }

    const invalid = workloads.some(
      (item) =>
        !Number.isInteger(item.requests) ||
        item.requests < 0 ||
        item.requests > 1_000_000_000 ||
        !Number.isInteger(item.inputTokens) ||
        item.inputTokens < 0 ||
        item.inputTokens > 10_000_000 ||
        !Number.isInteger(item.outputTokens) ||
        item.outputTokens < 0 ||
        item.outputTokens > 10_000_000 ||
        !Number.isFinite(item.repeatedPrefixPercent) ||
        item.repeatedPrefixPercent < 0 ||
        item.repeatedPrefixPercent > 100 ||
        !Number.isFinite(item.batchEligibilityPercent) ||
        item.batchEligibilityPercent < 0 ||
        item.batchEligibilityPercent > 100
    );

    if (invalid) {
      setError(
        "Enter valid values: requests must be whole numbers up to 1 billion, tokens up to 10 million, and percentages between 0 and 100."
      );
      return;
    }

    setLoading(true);
    const requestId = ++calcRequestId.current;

    try {
      const { data } = await apiClient.post<unknown>("/costs/optimize", { workloads });

      if (
        !data ||
        typeof data !== "object" ||
        !("success" in data) ||
        data.success !== true
      ) {
        throw new Error("Optimization failed.");
      }

      if (!isOptimizationResponse(data)) throw new Error("The API returned an invalid optimization response. Please try again.");
      if (requestId === calcRequestId.current) setResult(data);
    } catch (err) {
      if (requestId === calcRequestId.current) setError(apiErrorMessage(err, "Something went wrong. Please try again."));
    } finally {
      if (requestId === calcRequestId.current) setLoading(false);
    }
  };

  const formatCurrency = (value: number | null) => {
    if (value === null || !Number.isFinite(value)) {
      return "Unavailable";
    }

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatLeverSavings = (value: number, priced: boolean) =>
    !priced ? "Unavailable" : value > 0 ? formatCurrency(value) : "No saving applied";

  // Calculate proportional widths for the cost comparison chart.
  const chartMax = result
    ? Math.max(
        result.summary.currentMonthlyCost,
        result.summary.finalMonthlyCost,
        1
      )
    : 1;

  const currentCostWidth = result
    ? (result.summary.currentMonthlyCost / chartMax) * 100
    : 0;

  const finalCostWidth = result
    ? (result.summary.finalMonthlyCost / chartMax) * 100
    : 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label="TokenWise home">
          <span className="brand-icon">T</span>
          <span>TokenWise</span>
        </Link>

        <p className="nav-label">WORKSPACE</p>

        <Link className="nav-item" to="/"><Sparkles size={16} /> Home</Link>
        <Link className="nav-item active" to="/optimizer" aria-current="page">▦ &nbsp; Optimizer</Link>


        <div className="sidebar-bottom">
          <div className="profile-avatar">P</div>

          <div>
            <strong>My Workspace</strong>
            <small>Free plan</small>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu-button" type="button" aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="breadcrumbs"><span>My Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>Optimizer</strong></span>

          <span className="status">
            <i /> Calculator ready
          </span>
        </header>
        {mobileMenuOpen && (
          <div className="mobile-drawer-backdrop" onClick={() => setMobileMenuOpen(false)}>
            <aside className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Main navigation" onClick={(event) => event.stopPropagation()}>
              <div className="mobile-drawer-header">
                <Link className="brand" to="/" onClick={() => setMobileMenuOpen(false)}><span className="brand-icon">T</span><span>TokenWise</span></Link>
                <button type="button" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)}><X size={20} /></button>
              </div>
              <nav>
                <Link to="/" onClick={() => setMobileMenuOpen(false)}><Sparkles size={16} /> Home</Link>
                <Link to="/optimizer" aria-current="page" onClick={() => setMobileMenuOpen(false)}>▦ &nbsp; Optimizer</Link>
              </nav>
            </aside>
          </div>
        )}

        <section className="page-heading">
          <div>
            <p className="eyebrow">LLM COST OPTIMIZER</p>

            <h1>Optimize your AI costs.<br /><span>Keep your intelligence.</span></h1>

            <p className="subtitle">
              Analyze your LLM workloads and estimate potential savings using published provider pricing in the TokenWise catalog.
            </p>
          </div>

          <a className="heading-badge" href="#workloads-section">
            <ArrowRight size={16} aria-hidden="true" /> Analyze my AI spend
          </a>
        </section>

        <section className="info-banner">
          <span>✦</span>

          <div>
            <strong>
              Start with your current AI workload
            </strong>

            <p>
              Add your providers and usage details. Review
              everything before running the cost analysis.
            </p>
          </div>
        </section>

        <section className="product-overview" aria-label="How TokenWise works">
          <div className="overview-step"><span>01</span><strong>Describe your workloads</strong><p>Enter providers, models, request volume and token usage. AI extraction is optional; manual entry stays available.</p></div>
          <div className="overview-step"><span>02</span><strong>Calculate current spend</strong><p>The backend uses exact catalog matches and shows pricing coverage so unknown prices remain visible.</p></div>
          <div className="overview-step"><span>03</span><strong>Review estimates</strong><p>See supported caching and batch estimates. Model recommendations and routing remain unavailable without verified candidates.</p></div>
        </section>
        <section className="catalog-note" aria-label="Catalog and optimization coverage">
          <div><h2>Transparent by design</h2><p>Provider selection is available for OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Groq and Together. Verified pricing currently covers only exact catalog entries.</p></div>
          <ul><li>Published catalog pricing and deterministic cost math</li><li>Prompt caching and batch estimates where catalog data supports them</li><li>Routing is not applied; capacity is hypothetical and opt-in</li><li>No login required; report contact data is requested only after results</li></ul>
        </section>

        {/* AI Workload Intake */}
        <section className="workload-section">
          <div className="section-heading">
            <div>
              <h2>AI workload assistant</h2>

              <p>
                Describe your AI usage in normal language.
                Review the extracted information before adding it.
              </p>
            </div>
          </div>

          <label className="assistant-description">
            Describe your AI workload
            <textarea
              value={aiDescription}
              onChange={(e) => setAiDescription(e.target.value)}
              placeholder="Example: We use GPT-4o for 10,000 monthly coding requests. Each request uses 1,000 input tokens and 500 output tokens."
              rows={4}
              maxLength={5000}
              aria-describedby="ai-description-help"
            />
            <small id="ai-description-help" className="field-help">Use counts stated in your description. Missing values remain unknown for your review.</small>
          </label>

          <button
            className="primary-button"
            onClick={extractWithAI}
            type="button"
            aria-busy={aiLoading}
            disabled={
              aiLoading || aiDescription.trim().length < 10
            }
            style={{ marginTop: "12px" }}
          >
              {aiLoading
              ? "Extracting workload..."
              : "Extract with AI"}
          </button>

          {aiError && (
            <div
              role="alert"
              style={{
                marginTop: "12px",
                padding: "12px",
                background: "#fee2e2",
                color: "#991b1b",
                borderRadius: "8px",
              }}
            >
              {aiError}

              <p style={{ marginBottom: 0 }}>
                You can still enter your workload manually below.
              </p>
            </div>
          )}

          {aiDraft && (
            <div
              className="workload-card"
              style={{ marginTop: "20px" }}
            >
              <h3>Review extracted workload</h3>

              {aiSimulated && (
                <p role="status" style={{ fontWeight: 700, color: "#7c4a03" }}>
                  Development Mock — Simulated AI Extraction
                </p>
              )}

              <p>
                Check the values and correct anything that is
                missing or inaccurate. Nothing will be calculated
                until you run the optimizer.
              </p>

              <div className="form-grid">
                {aiFieldDefinitions.map(
                  ({ key, label, numeric }) => {
                    const field = aiDraft[key];

                    return (
                      <label key={key}>
                        {label}

                        <input
                          type={numeric ? "number" : "text"}
                          min={numeric ? 0 : undefined}
                          max={
                            numeric
                              ? key === "requests"
                                ? 1_000_000_000
                                : key === "inputTokens" ||
                                    key === "outputTokens"
                                  ? 10_000_000
                                  : 100
                              : undefined
                          }
                          step={numeric ? (key === "repeatedPrefixPercent" || key === "batchEligibilityPercent" ? "any" : "1") : undefined}
                          value={field.value ?? ""}
                          placeholder="Unknown — enter a value"
                          onChange={(e) =>
                            updateAIField(
                              key,
                              e.target.value,
                              numeric
                            )
                          }
                        />

                        <small className={`provenance provenance-${field.provenance}`}>
                          {field.provenance.toUpperCase()} ·{" "}
                          {field.explanation}
                        </small>
                      </label>
                    );
                  }
                )}
              </div>

              <button
                className="primary-button"
                onClick={addAIWorkloadToOptimizer}
                style={{
                  marginTop: "18px",
                  width: "100%",
                }}
              >
                Confirm & Add to Optimizer →
              </button>
            </div>
          )}
        </section>

        {/* Manual Workload Optimizer */}
        <section
          id="workloads-section"
          className="workload-section"
        >
          <div className="section-heading">
            <div>
              <h2>Your workloads</h2>

              <p>
                Add the models and usage you want to optimize.
              </p>
            </div>

            <span className="count">
              {workloads.length} workload(s)
            </span>
          </div>

          {workloads.map((workload, index) => (
            <div className="workload-card" key={workload.id}>
              <div className="workload-title">
                <strong>Workload {index + 1}</strong>

                {workloads.length > 1 && (
                  <button
                    className="remove-button"
                    onClick={() =>
                      removeWorkload(workload.id)
                    }
                    type="button"
                    aria-label={`Remove workload ${index + 1}`}
                  >
                    <Trash2 size={15} aria-hidden="true" /> Remove
                  </button>
                )}
              </div>

              <div className="form-grid">
                <label>
                  Provider

                  <select
                    value={workload.provider}
                    onChange={(e) => {
                      const provider = e.target.value;
                      calcRequestId.current += 1;
                      reportRequestId.current += 1;
                      setLoading(false);
                      setReportLoading(false);

                      setWorkloads((previous) =>
                        previous.map((item) =>
                          item.id === workload.id
                            ? {
                                ...item,
                                provider,
                                model:
                                  modelsByProvider[provider][0],
                              }
                            : item
                        )
                      );

                      setResult(null);
                      setError("");
                      setReportSuccess(null);
                    }}
                  >
                    {providers.map((provider) => (
                      <option key={provider} value={provider}>
                        {provider === "Gemini" ? "Google Gemini" : provider}
                      </option>
                    ))}
                  </select>
                  <small className="field-help">Choose the provider currently serving this workload.</small>
                </label>

                <label>
                  Model <span className="field-help">Catalog models have verified prices; Other / Unknown is intentionally unpriced.</span>

                  <select
                    value={workload.model}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "model",
                        e.target.value
                      )
                    }
                  >
                    {!((modelsByProvider[workload.provider] || ["Other / Unknown"]).includes(workload.model)) && (
                      <option value={workload.model}>{workload.model} (not in catalog; pricing unavailable)</option>
                    )}
                    {(
                      modelsByProvider[workload.provider] || [
                        "Other / Unknown",
                      ]
                    ).map((model) => (
                      <option key={model} value={model}>
                        {model === "Other / Unknown" ? "Other / unknown (pricing unavailable)" : model === "GPT-4o" ? "GPT-4o (deprecated catalog price)" : model}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Monthly requests

                  <input
                    type="number"
                    required
                    min="0"
                    max="1000000000"
                    step="1"
                    aria-invalid={!isValidWorkloadFieldNumber(workload.requests, 1_000_000_000, true)}
                    value={Number.isFinite(workload.requests) ? workload.requests : ""}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "requests",
                        e.target.value === "" ? Number.NaN : Number(e.target.value)
                      )
                    }
                  />
                  {!isValidWorkloadFieldNumber(workload.requests, 1_000_000_000, true) && <small className="field-error">Enter a whole number from 0 to 1 billion.</small>}
                </label>

                <label>
                  Input tokens / request

                  <input
                    type="number"
                    required
                    min="0"
                    max="10000000"
                    step="1"
                    aria-invalid={!isValidWorkloadFieldNumber(workload.inputTokens, 10_000_000, true)}
                    value={Number.isFinite(workload.inputTokens) ? workload.inputTokens : ""}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "inputTokens",
                        e.target.value === "" ? Number.NaN : Number(e.target.value)
                      )
                    }
                  />
                  <small className="field-help">Average tokens sent with each request.</small>
                  {!isValidWorkloadFieldNumber(workload.inputTokens, 10_000_000, true) && <small className="field-error">Enter a whole number from 0 to 10 million.</small>}
                </label>

                <label>
                  Output tokens / request

                  <input
                    type="number"
                    required
                    min="0"
                    max="10000000"
                    step="1"
                    aria-invalid={!isValidWorkloadFieldNumber(workload.outputTokens, 10_000_000, true)}
                    value={Number.isFinite(workload.outputTokens) ? workload.outputTokens : ""}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "outputTokens",
                        e.target.value === "" ? Number.NaN : Number(e.target.value)
                      )
                    }
                  />
                  <small className="field-help">Average tokens generated with each request.</small>
                  {!isValidWorkloadFieldNumber(workload.outputTokens, 10_000_000, true) && <small className="field-error">Enter a whole number from 0 to 10 million.</small>}
                </label>

                <label>
                  Task type

                  <select
                    value={workload.taskType}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "taskType",
                        e.target.value
                      )
                    }
                  >
                    {[
                      "General",
                      "Coding",
                      "Customer Support",
                      "Summarization",
                      "Classification",
                      "Reasoning",
                    ].map((task) => (
                      <option key={task} value={task}>
                        {task}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quality requirement

                  <select
                    value={workload.qualityRequirement}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "qualityRequirement",
                        e.target.value
                      )
                    }
                  >
                    {[
                      "Cost-optimized",
                      "Balanced",
                      "High-quality",
                    ].map((quality) => (
                      <option key={quality} value={quality}>
                        {quality}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Repeated prefix (%)

                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    aria-invalid={!isValidWorkloadFieldNumber(workload.repeatedPrefixPercent, 100, false)}
                    value={Number.isFinite(workload.repeatedPrefixPercent) ? workload.repeatedPrefixPercent : ""}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "repeatedPrefixPercent",
                        e.target.value === "" ? Number.NaN : Number(e.target.value)
                      )
                    }
                  />
                  <small className="field-help">Share of input tokens with a reusable prefix.</small>
                  {!isValidWorkloadFieldNumber(workload.repeatedPrefixPercent, 100, false) && <small className="field-error">Enter a percentage from 0 to 100.</small>}
                </label>

                <label>
                  Batch eligibility (%)

                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    aria-invalid={!isValidWorkloadFieldNumber(workload.batchEligibilityPercent, 100, false)}
                    value={Number.isFinite(workload.batchEligibilityPercent) ? workload.batchEligibilityPercent : ""}
                    onChange={(e) =>
                      updateWorkload(
                        workload.id,
                        "batchEligibilityPercent",
                        e.target.value === "" ? Number.NaN : Number(e.target.value)
                      )
                    }
                  />
                  <small className="field-help">Share of requests that can run asynchronously in a batch.</small>
                  {!isValidWorkloadFieldNumber(workload.batchEligibilityPercent, 100, false) && <small className="field-error">Enter a percentage from 0 to 100.</small>}
                </label>
              </div>
            </div>
          ))}

          <button
            className="add-button"
            onClick={addWorkload}
            disabled={workloads.length >= 20}
            type="button"
          >
            <Plus size={16} aria-hidden="true" /> Add another workload
          </button>

          <div className="form-footer">
            <span>
              Your inputs are saved automatically in this browser.
            </span>

            <button
              className="primary-button"
              onClick={saveWorkloads}
              type="button"
            >
              <Save size={16} aria-hidden="true" /> Save workloads
            </button>
          </div>
          {savedMessage && <p role="status" className="inline-success"><Check size={16} aria-hidden="true" /> {savedMessage}</p>}

          <button
            className="primary-button"
            onClick={analyzeWorkloads}
            disabled={loading}
            type="button"
            style={{
              width: "100%",
              marginTop: "16px",
            }}
          >
            {loading
              ? "Analyzing workloads..."
              : "Calculate & Optimize"}
          </button>

          {error && (
            <div
              role="alert"
              style={{
                marginTop: "16px",
                padding: "14px",
                borderRadius: "8px",
                background: "#fee2e2",
                color: "#991b1b",
              }}
            >
              {error}
            </div>
          )}
        </section>

        {/* Optimization Results Dashboard */}
        {result && (
          <section
            className="workload-section"
            style={{ marginTop: "28px" }}
          >
            <div className="section-heading">
              <div>
                <h2>Optimization results</h2>
                <p>{result.message}</p>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="form-grid">
              <div className="metric-card">
                <p>{result.summary.unpricedWorkloads ? "Current cost (priced workloads)" : "Current monthly spend"}</p>

                <h2>
                  {formatCurrency(result.summary.pricedWorkloads > 0 ? result.summary.currentMonthlyCost : null)}
                </h2>
              </div>

              <div className="metric-card metric-card-blue">
                <p>{result.summary.unpricedWorkloads ? "Optimized cost (priced workloads)" : "Optimized monthly spend"}</p>

                <h2>
                  {formatCurrency(result.summary.pricedWorkloads > 0 ? result.summary.finalMonthlyCost : null)}
                </h2>
              </div>

              <div className="metric-card metric-card-green">
                <p>{result.summary.unpricedWorkloads ? "Savings on priced workloads" : "Estimated monthly savings"}</p>

                <h2>
                  {formatCurrency(result.summary.pricedWorkloads > 0 ? result.summary.totalMonthlySavings : null)}
                </h2>
              </div>

              <div className="metric-card">
                <p>Savings percentage</p>

                <h2>
                  {result.summary.pricedWorkloads > 0 ? `${result.summary.savingsPercentage.toFixed(2)}%` : "Unavailable"}
                </h2>
              </div>
              <div className="metric-card">
                <p>{result.summary.unpricedWorkloads ? "Annualized priced savings" : "Estimated annual savings"}</p>
                <h2>{formatCurrency(result.summary.pricedWorkloads > 0 ? result.summary.totalMonthlySavings * 12 : null)}</h2>
                <small>Monthly estimate × 12; projection only.</small>
              </div>
            </div>

            {/* Cost Comparison Chart */}
            {result.summary.pricedWorkloads > 0 ? <div
              className="workload-card"
              role="group"
              aria-label="Monthly cost comparison for priced workloads"
              style={{ marginTop: "24px" }}
            >
              <h3>Monthly cost comparison</h3>

              <p>
                Current estimated spend versus optimized estimated
                spend.
              </p>

              <div style={{ marginTop: "24px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    marginBottom: "8px",
                  }}
                >
                  <strong>Current cost</strong>

                  <strong>
                    {formatCurrency(result.summary.currentMonthlyCost)}
                  </strong>
                </div>

                <div
                  style={{
                    height: "14px",
                    background: "#e5e7eb",
                    borderRadius: "20px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    role="img"
                    aria-label="Current monthly cost comparison bar"
                    style={{
                      width: `${currentCostWidth}%`,
                      height: "100%",
                      background: "#64748b",
                      borderRadius: "20px",
                      transition: "width 0.4s ease",
                    }}
                  />
                </div>
              </div>

              <div style={{ marginTop: "20px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    marginBottom: "8px",
                  }}
                >
                  <strong>Optimized cost</strong>

                  <strong>
                    {formatCurrency(result.summary.finalMonthlyCost)}
                  </strong>
                </div>

                <div
                  style={{
                    height: "14px",
                    background: "#e5e7eb",
                    borderRadius: "20px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    role="img"
                    aria-label="Optimized monthly cost comparison bar"
                    style={{
                      width: `${finalCostWidth}%`,
                      height: "100%",
                      background: "#16a34a",
                      borderRadius: "20px",
                      transition: "width 0.4s ease",
                    }}
                  />
                </div>
              </div>

              <p style={{ marginTop: "20px" }}>
                Estimated monthly savings:{" "}
                <strong>
                  {formatCurrency(result.summary.totalMonthlySavings)}
                </strong>
              </p>

              {result.summary.unpricedWorkloads > 0 && (
                <p>
                  This comparison excludes{" "}
                  {result.summary.unpricedWorkloads} unpriced
                  workload(s).
                </p>
              )}

              {result.summary.totalMonthlySavings === 0 && (
                <p className="result-note"><CircleAlert size={17} aria-hidden="true" /> No verified cost reduction was identified with the available pricing and optimization data.</p>
              )}
              {result.summary.totalMonthlySavings < 50 && <p className="result-note">Estimated savings are below $50 per month with the available pricing and workload assumptions; no significant reduction was identified.</p>}
              {result.summary.totalMonthlySavings >= 50 && result.summary.totalMonthlySavings <= 1000 && <p className="result-note">These are estimated savings from the listed workload assumptions, not guaranteed provider billing reductions.</p>}
              {result.summary.totalMonthlySavings > 1000 && <p className="result-note result-note-warning">Estimated savings exceed $1,000/month. Meterline committed capacity is a hypothetical additional 20% discount on eligible remaining spend; it is not a provider offer or guaranteed saving.</p>}
              {result.summary.pricedWorkloads > 0 && (() => {
                const contributions = [
                  { label: "Model downgrade", value: result.results.reduce((sum, item) => sum + item.modelSelectionSavings, 0) },
                  { label: "Prompt caching", value: result.results.reduce((sum, item) => sum + item.cachingSavings, 0) },
                  { label: "Batch pricing", value: result.results.reduce((sum, item) => sum + item.batchSavings, 0) },
                  { label: "Routing", value: 0 },
                  { label: "Committed capacity", value: result.results.reduce((sum, item) => sum + item.capacitySavings, 0) },
                ];
                const total = contributions.reduce((sum, item) => sum + item.value, 0);
                return <section className="savings-contributions" aria-label="Savings contribution chart">
                  <h3>Savings contributions</h3>
                  {total === 0 ? <p>No savings contributions are available for these workloads.</p> : <div role="img" aria-label={`Savings contributions: ${contributions.map((item) => `${item.label} ${formatCurrency(item.value)}`).join(", ")}`}>
                    {contributions.map((item) => <div className="contribution-row" key={item.label}><span>{item.label}</span><div className="contribution-track"><div className="contribution-fill" style={{ width: `${Math.max(item.value > 0 ? 2 : 0, item.value / total * 100)}%` }} /></div><strong>{formatCurrency(item.value)}</strong></div>)}
                  </div>}
                  <p className="field-help">Values are backend estimates. Routing is not applied without verified candidates.</p>
                </section>;
              })()}
            </div> : <div className="result-note result-note-warning" role="status"><CircleAlert size={18} aria-hidden="true" /><div><strong>Cost comparison unavailable</strong><p>No workload has verified pricing in the current catalog. Add a supported model or treat the result as unknown.</p></div></div>}

            {/* Workload Breakdown */}
            <h3 style={{ marginTop: "24px" }}>
              Workload breakdown
            </h3>

            {result.results.map((item) => (
              <div
                className="workload-card"
                key={item.workloadId}
                style={{ marginTop: "12px" }}
              >
                <strong>
                  {item.originalProvider
                    ? `${item.originalProvider} / ${item.originalModel}`
                    : item.originalModel}
                </strong>

                <p>
                  Selected model:{" "}
                  {item.selectedProvider
                    ? `${item.selectedProvider} / ${item.selectedModel}`
                    : item.selectedModel}
                </p>

                <p>
                  Current cost:{" "}
                  {formatCurrency(item.currentMonthlyCost)}
                </p>

                <p>
                  Final cost:{" "}
                  {formatCurrency(item.finalMonthlyCost)}
                </p>

                <p>
                  Savings: {item.pricingAvailable ? `${formatCurrency(item.totalSavings)} (${item.savingsPercentage.toFixed(2)}%)` : "Unavailable"}
                </p>

                {!item.pricingAvailable && (
                  <p>
                    Pricing unavailable for this workload.
                    It is excluded from the priced cost calculation.
                  </p>
                )}

                {item.optimizations && (
                  <div className="optimization-list">
                    <strong>Optimization breakdown</strong>

                    <p>
                      <span>Model selection · {formatLeverSavings(item.modelSelectionSavings, item.pricingAvailable)}</span>
                      {item.optimizations.modelSelection}
                    </p>

                    <p>
                      <span>Prompt caching · {formatLeverSavings(item.cachingSavings, item.pricingAvailable)}</span>{item.optimizations.caching}
                    </p>

                    <p>
                      <span>Batch pricing · {formatLeverSavings(item.batchSavings, item.pricingAvailable)}</span>{item.optimizations.batch}
                    </p>

                    <p>
                      <span>Routing · not applied</span>{item.optimizations.routing}
                    </p>

                    <p>
                      <span>Committed capacity · {formatLeverSavings(item.capacitySavings, item.pricingAvailable)}</span>{item.optimizations.capacity}
                    </p>
                  </div>
                )}
              </div>
            ))}

            {/* Pricing Coverage */}
            <div
              className="workload-card"
              style={{ marginTop: "20px" }}
            >
              <h3>Pricing coverage</h3>

              <p>
                Total workloads: {result.summary.totalWorkloads}
              </p>

              <p>
                Priced workloads: {result.summary.pricedWorkloads}
              </p>

              <p>
                Unpriced workloads: {result.summary.unpricedWorkloads}
              </p>

              <p>
                Only workloads with available pricing are included
                in the priced cost calculation.
              </p>
            </div>

            <div className="workload-card" style={{ marginTop: "20px" }}>
              <h3>Email this report</h3>
              <p>We’ll save a public summary and email its link after you give consent. Workload details and contact information are not shown on the public report.</p>
              <p className="field-help">Your contact details remain private. The public report contains aggregate results only.</p>
              <form className="report-form" onSubmit={submitReport}>
                <div className="form-grid" style={{ marginTop: "12px" }}>
                  <label>
                    Email address <span aria-hidden="true">*</span>
                    <input type="email" autoComplete="email" required maxLength={254} value={reportEmail} onChange={(event) => setReportEmail(event.target.value)} />
                  </label>
                  <label>
                    Name (optional)
                    <input type="text" autoComplete="name" maxLength={120} value={reportName} onChange={(event) => setReportName(event.target.value)} />
                  </label>
                  <label>
                    Company (optional)
                    <input type="text" autoComplete="organization" maxLength={160} value={reportCompany} onChange={(event) => setReportCompany(event.target.value)} />
                  </label>
                  <label>
                    Role (optional)
                    <select value={reportRole} onChange={(event) => setReportRole(event.target.value)}>
                      <option value="">Select role</option>
                      <option value="Founder / Executive">Founder / Executive</option>
                      <option value="Engineering">Engineering</option>
                      <option value="Finance">Finance</option>
                      <option value="Operations">Operations</option>
                      <option value="Product">Product</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label>
                    Monthly AI spend (optional)
                    <select value={reportMonthlySpendRange} onChange={(event) => setReportMonthlySpendRange(event.target.value)}>
                      <option value="">Select range</option>
                      <option value="Under $1k">Under $1k</option>
                      <option value="$1k-$10k">$1k-$10k</option>
                      <option value="$10k-$50k">$10k-$50k</option>
                      <option value="$50k-$250k">$50k-$250k</option>
                      <option value="$250k+">$250k+</option>
                    </select>
                  </label>
                </div>
                <label className="honeypot" aria-hidden="true">
                  Website
                  <input type="text" tabIndex={-1} autoComplete="off" value={reportWebsite} onChange={(event) => setReportWebsite(event.target.value)} />
                </label>
                <label className="checkbox-label">
                  <input type="checkbox" checked={reportConsent} onChange={(event) => setReportConsent(event.target.checked)} required />
                  <span>I consent to TokenWise storing my email and sending this report.</span>
                </label>
                <button className="primary-button" type="submit" disabled={reportLoading || !reportConsent} aria-busy={reportLoading}>
                  {reportLoading ? "Preparing report…" : "Email my report"}
                </button>
              </form>
              {reportError && <p role="alert" style={{ color: "#991b1b" }}>{reportError}</p>}
              {reportSuccess && (
                <div role="status" className="report-result">
                  <p>Report saved. <a href={reportSuccess.report.url} target="_blank" rel="noreferrer">Open public report</a></p>
                  <p>{reportSuccess.email.status === "sent"
                    ? "The email provider confirmed delivery submission."
                    : reportSuccess.email.status === "sending"
                      ? "Email status is still being confirmed. Your report link is available above."
                      : reportSuccess.email.status === "pending"
                        ? "Your report was saved and email delivery is pending. Your public report link is available above."
                      : "Email delivery failed or is not configured. Your report is still available at the link above."}</p>
                </div>
              )}
            </div>
          </section>
        )}

        <footer>
          TokenWise · Optimize your AI spend. Keep your intelligence.
        </footer>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/optimizer" element={<Dashboard />} />
      <Route path="/report/:reportId" element={<PublicReportPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
