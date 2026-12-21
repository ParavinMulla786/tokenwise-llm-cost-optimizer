# METRICS

## North Star

Use **completed, decision-ready cost analyses per month** as the North Star, where an analysis is decision-ready only when the user submits at least one workload, receives a backend calculation, and sees pricing coverage plus the assumptions behind the result. This measures delivered utility rather than frequent visits to a tool that may be used occasionally. No current usage baseline is available.

## Input metrics

1. Workload completion rate: sessions that receive a valid calculation divided by sessions that start workload entry.
2. Pricing coverage: priced workloads divided by all submitted workloads, reported alongside the provider/model mix.
3. Report intent rate: users who voluntarily request a report divided by users who see a completed result. Keep this separate from successful storage and email delivery.

## Instrumentation plan

Use privacy-minimizing events such as `workload_started`, `calculation_completed`, `pricing_coverage_shown`, `report_requested`, and `report_delivery_status`. Do not send raw workload descriptions, email addresses, company names, or token-level inputs to analytics. Document retention and consent before enabling a third-party analytics service. Distinguish client events from backend-confirmed outcomes and deduplicate using non-sensitive request identifiers.

## Reports, leads, and calls

Count a report only after the backend confirms persistence; record email status separately as sent, pending, or failed. Count a lead only after explicit consent and successful storage. Define a qualified call in advance (target role, recurring workload, and a concrete evaluation need) and measure booked and completed calls separately. Do not infer a call from a report request.

## Direction change

If most target users cannot obtain useful results because pricing coverage is low, or if completed analyses do not lead to a stated decision, prioritize catalog coverage and workflow clarity over acquisition. Make that decision from a sufficient cohort and qualitative interviews, not from an invented threshold or a single anecdote. No real metric values are claimed.
