import { ArrowRight, Check, ChevronRight, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const providers = ["OpenAI", "Anthropic", "Google Gemini", "Mistral", "DeepSeek", "Groq", "Together"];

export default function LandingPage() {
  return (
    <div className="landing-shell">
      <header className="landing-header">
        <Link className="landing-brand" to="/">
          <span className="brand-icon" aria-hidden="true">T</span>
          <span>TokenWise</span>
        </Link>
        <nav aria-label="Landing navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#providers">Providers</a>
          <a href="#faq">FAQ</a>
        </nav>
        <Link className="landing-nav-cta" to="/optimizer">Analyze my AI spend <ArrowRight size={15} /></Link>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-eyebrow"><Sparkles size={14} /> LLM cost intelligence</p>
            <h1>Optimize your AI costs.<br /><span>Keep your intelligence.</span></h1>
            <p>Estimate current LLM spend, review transparent optimization assumptions, and create a shareable aggregate report without an account.</p>
            <div className="landing-actions">
              <Link className="landing-primary" to="/optimizer">Analyze my AI spend <ArrowRight size={17} /></Link>
              <a className="landing-secondary" href="#how-it-works">See how it works <ChevronRight size={16} /></a>
            </div>
            <div className="landing-trust"><ShieldCheck size={16} /> No login. Manual entry remains available.</div>
          </div>

          <div className="landing-preview" aria-label="Example TokenWise cost calculation">
            <div className="preview-header"><span>Example workload</span><span>Catalog match</span></div>
            <div className="preview-provider"><span>OpenAI</span><strong>GPT-4o · deprecated catalog price</strong></div>
            <div className="preview-grid">
              <div><span>Monthly requests</span><strong>100,000</strong></div>
              <div><span>Input / request</span><strong>2,000</strong></div>
              <div><span>Output / request</span><strong>500</strong></div>
            </div>
            <div className="preview-result">
              <span>Estimated monthly cost</span>
              <strong>$1,000.00</strong>
              <small>Input $500 + output $500. Exact catalog calculation.</small>
            </div>
          </div>
        </section>

        <section className="landing-section" id="how-it-works">
          <p className="landing-eyebrow">How it works</p>
          <h2>From usage details to transparent estimates</h2>
          <div className="landing-steps">
            <article><span>01</span><h3>Describe or enter workloads</h3><p>Use AI extraction or manual entry. Missing values stay unknown until you review them.</p></article>
            <article><span>02</span><h3>Calculate exact catalog costs</h3><p>The backend matches provider/model pairs and shows when pricing is unavailable.</p></article>
            <article><span>03</span><h3>Review optimization assumptions</h3><p>See caching, batch, model, routing, and capacity explanations without fabricated savings.</p></article>
          </div>
        </section>

        <section className="landing-section landing-provider-section" id="providers">
          <div>
            <p className="landing-eyebrow">Provider coverage</p>
            <h2>Built for a multi-provider workload</h2>
            <p>Choose from the supported provider list. Exact pricing is shown only for catalog entries with verified source data.</p>
          </div>
          <div className="provider-list">{providers.map((provider) => <span key={provider}><Check size={14} /> {provider}</span>)}</div>
        </section>

        <section className="landing-section landing-method">
          <div>
            <p className="landing-eyebrow">Methodology</p>
            <h2>Honest estimates, clearly explained</h2>
          </div>
          <div className="method-grid">
            <article><h3>Exact catalog matching</h3><p>Only exact provider/model pairs receive catalog pricing.</p></article>
            <article><h3>Separate token costs</h3><p>Input and output tokens are calculated independently.</p></article>
            <article><h3>No double-counting</h3><p>Caching and batch estimates are applied sequentially to remaining eligible spend.</p></article>
            <article><h3>Unavailable stays unavailable</h3><p>Unknown models and unsupported recommendations are never assigned fake prices.</p></article>
          </div>
        </section>

        <section className="landing-section landing-faq" id="faq">
          <p className="landing-eyebrow">FAQ</p>
          <h2>Common questions</h2>
          <details><summary>Do I need an account?</summary><p>No. The optimizer works without login or signup.</p></details>
          <details><summary>Can I use manual entry?</summary><p>Yes. Manual workload entry remains available if AI intake is unavailable.</p></details>
          <details><summary>Are savings guaranteed?</summary><p>No. Results are informational estimates based on saved catalog pricing and workload assumptions.</p></details>
          <details><summary>Will private report details be public?</summary><p>No. Public reports contain aggregate estimates only. Email and company details remain private.</p></details>
        </section>
      </main>

      <footer className="landing-footer">
        <Link className="landing-brand" to="/"><span className="brand-icon">T</span><span>TokenWise</span></Link>
        <p>LLM cost estimates are informational and not guaranteed provider billing reductions.</p>
        <Link to="/optimizer">Open optimizer <ArrowRight size={15} /></Link>
      </footer>
    </div>
  );
}
