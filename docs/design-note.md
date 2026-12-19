# Design note — where judgment lives, and what breaks first

*Draft for the submission discussion. The [October example](how-the-application-works.md) demonstrates a mismatch via a compatible endpoint. See the [December checks](work-breakdown.md#december-19-2026-review-and-regression-checks) for controlled evidence. Direct OpenAI and matched-case accuracy remain open.*

## What it does

Staff can prepare and inspect a guideline and chart independently. Aira saves the rules and facts with their sources, then checks the selected request against the policy. A mismatch stops the assessment. An ambiguous request needs clarification. For an applicable request, Aira maps evidence to requirements and computes a checklist with page citations. Staff can export the saved review in Markdown or JSON. The insurer makes the coverage decision.

## Where judgment lives

- **Model:** policy text → criteria, connectives, sections, and predicate kinds; candidate applicability; chart facts and narrative finding statuses. Every claim must be backed by exact quotes, and the model's output is treated as an untrusted candidate.
- **Code:** page accounting and input rejection; exact-quote citation resolution; source coverage checks; graph compilation and validation; recomputing numeric and date findings from cited quantities; three-valued AND/OR; readiness blockers; the status/outcome lifecycle. Nothing payer- or procedure-specific.
- **Staff:** select/clarify request metadata; resolve metadata conflicts with a reason; resolve clinical contradictions by adding documentation (no override); the final submission decision.

## Data vs code

- **Data:** original PDFs, extraction revisions, versioned policy builds (criteria, paths, nodes, sections, issues and coverage), chart fact builds, checkpoints, findings, staff annotations, configuration (model, limits), and the reviewed evaluation expectations.
- **Code:** prompts (versioned + hashed), schemas, validators, the evaluator, the workflow.

Consequence: a new guideline needs no code change — it is data. A new kind of rule semantics (calendar-month durations, unit conversion) needs code, and until then surfaces as a blocking review issue rather than a guess. The BCBS vein policy appears only in tests and examples.

## Guideline preparation and reuse

The compiler groups whole source blocks into sections. Each section needs interpretation and an audit. Additional calls reconcile references and merge procedure scopes as needed. The [recorded 14-page guideline](how-the-application-works.md) produced 39 sections and took tens of minutes to prepare. The call count and runtime depend on the source, model and retries.

Later assessments can reuse the completed version. If a build fails, a linked retry can reuse compatible checkpoints. Missing audit coverage prevents publication as a complete build. Independent review still has to establish that the extracted rules reflect the source.

## What breaks first — guideline change

1. **Exact citations.** Whitespace can vary within a block. Paraphrases and quotes spanning blocks cannot resolve as one citation. Unresolved chart evidence can leave a blocking issue.
2. **Output budget.** Long policies may exceed the provisional 4,096-token default → `invalid_output` (incomplete); `AIRA_MAX_OUTPUT_TOKENS` raises it.
3. **Unsupported semantics** → `review_required` instead of satisfied.
4. **Omitted conditions.** Code cannot detect a governing condition the model never extracted; only known unresolved sections block. The control is independent annotated evaluation.
5. **Layout.** Logos, scans, annotations reject the whole document (conservative).
6. **Version/applicability ambiguity** → `needs_input`.

## What breaks first — messy chart

1. **Scans and faxes.** The default parser rejects raster content. Image-only OCR requires explicit parser configuration and Tesseract.
2. **Dates not in labelled ISO form** leave date predicates at `needs_review`; conflicting dates → conflicting.
3. **Repeated short phrases** → an ambiguous quote → citation failure; needs longer quotes.
4. **Long charts** must fit one chart build request including its reserved output. Assessment stages have a separate 200,000-character guardrail.
5. **Contradictions, wrong side, post-cutoff evidence** → conflicting/needs_review, not met.

## Observed so far

- The supplied pair is a UHC pacemaker chart against the BCBS vein policy — an applicability mismatch that correctly stops before necessity work.
- The context-guardrail defect (serialized geometry counted against the limit) was found and fixed during implementation.
- The example stopped before evidence mapping. A matched-case semantic benchmark and a direct OpenAI run from a clean checkout remain open.

## Extensions (not built)

Possible extensions include retrieval with measured evidence recall, more predicate kinds, multi-document charts and shared storage.

---

Owner docs: [architecture](architecture.md) · [contracts](contracts.md) · [decisions](decisions.md) · [results](results/) · [evaluation](evaluation.md)
