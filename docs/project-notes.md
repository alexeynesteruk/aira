# Aira project notes

Updated December 19, 2026. The [latest local checks](work-breakdown.md#december-19-2026-review-and-regression-checks) cover the application through `24da867`. See [How Aira works](how-the-application-works.md) for the October live example. Its OpenAI-compatible endpoint returned a cited mismatch before evidence mapping. Direct OpenAI and matched-case accuracy remain unverified.

---

## 1. Product purpose

Aira is a narrow prior-authorization **evidence checklist** for clinic staff.

One assessment consumes:

1. one uploaded insurer guideline PDF,
2. one uploaded patient chart PDF, and
3. one selected procedure request (procedure/code, anatomy/laterality, payer, plan, service date, optional assessment cutoff).

It produces a cited readiness review: applicable policy requirements, chart evidence, missing documentation, contrary evidence, conflicts, unsupported interpretation, and operational failures. It never issues an insurer approval or denial and never generates treatment recommendations.

The supplied example is a **mismatch** between a UHC pacemaker chart against a BCBS Florida vein policy. The correct behavior is to stop at applicability with citations, not to produce a favorable necessity result.

## 2. Staff journey

1. Upload a guideline and chart. Each document can be prepared independently.
2. Inspect build progress, coverage, issues, and saved versions.
3. Select completed policy/chart builds (optional explicit pins).
4. Confirm or clarify the request; ambiguous procedures, plans, dates, or scope cause `needs_input`.
5. Review applicability. A confirmed mismatch ends the assessment before necessity work.
6. Review requirements grouped by the policy's AND/OR structure, with policy and chart citations.
7. Resolve conflicts or identify missing documentation. Clinical evidence cannot be overridden in the UI.
8. Export JSON or Markdown. Changed inputs create a new assessment; prior results remain unchanged.

## 3. Architectural rules

- **Independent extraction:** guideline preparation receives only the guideline; chart preparation receives only the chart. Neither receives the other document, the selected request, or staff annotations.
- **Reusable artifacts:** a new patient or changed request reuses the saved guideline build. A changed guideline reuses saved chart facts.
- **Applicability before necessity:** payer/plan, procedure scope, dates, and effective period are checked before findings are mapped.
- **Model interprets; code validates and decides.** Model output is always an untrusted candidate.
- **One local process:** FastAPI serves the API and built React UI; bounded in-process workers for builds and assessments; SQLite metadata plus content-addressed files in a local data directory.
- **Local infrastructure.** Jobs use in-process queues. Inference requires a configured provider. There is no external queue, retrieval service, cloud store or payer connection.
- **Observability is not a separate module:** usage and failure facts live on `RunRecord.usage`, `StageUsage`, `BuildRecord.usage`, and typed errors.

## 4. Processing pipeline

### 4.1 Document preparation

**Guideline build (WP-19):**

1. Native extraction retains every page and block.
2. `plan_sections` groups all source blocks into bounded structural chunks. Blocks are atomic; no block is split to meet a budget. Context carries adjacent blocks, parent headings, and table headers.
3. Each section is interpreted with `policy_section`, validated against its supplied source context, and checkpointed immutably.
4. `policy_reconcile` resolves definitions, references, and cross-section relationships. Very large builds use bounded groups and then `policy_merge`; a final merge is also bounded.
5. Every section is audited with `policy_audit`; every primary block must receive exactly one disposition.
6. `compile_policy` builds the final `Policy` with named procedure/scope paths, source-checked nodes/criteria, issues, and coverage.
7. Publication requires extraction, completed sections, and audited coverage. A failed/partial build cannot look complete.

**Chart build:** a separate bounded whole-chart call produces `ChartData` with sourced facts and interpretation issues. It has no policy, request, or annotation input.

### 4.2 Assessment

1. `extracting`: parse/reuse both extractions; validate source identities.
2. `interpreting_policy` / `extracting_chart`: load or create the saved build artifacts.
3. `checking_applicability`: `scope` selects a request and a policy path; returns `applicable`, `mismatch`, or `unresolved`.
4. `mapping_evidence`: map saved facts to the selected criteria. Findings may reference only existing fact IDs; facts cannot be added, dropped, or rewritten.
5. `validating`: revalidate citations, references, predicates, dates, units, anatomy, and time context.
6. `evaluating`: three-valued aggregation plus independent readiness blockers.

A mismatch returns a `completed` run with `applicability_mismatch` and no necessity evaluation. Unresolved scope returns `needs_input`. Processing failures return `failed`/`interrupted` with operational diagnostics.

## 5. Domain semantics

### 5.1 Finding states

| Status | Logical value | Meaning |
| --- | --- | --- |
| `met` | true | Cited evidence supports the full requirement in context. |
| `not_met` | false | Cited evidence establishes contrary evidence. |
| `missing` | unknown | Relevant documentation was not found in successfully processed input. |
| `conflicting` | unknown | Incompatible evidence remains unresolved. |
| `needs_review` | unknown | Interpretation or supported computation cannot determine the requirement. |

Absence is never treated as a negative finding. Negation is interpreted relative to the requirement.

### 5.2 Aggregation

Kleene-style three-valued logic in `backend/app/assessment/rules.py`:

- `all`: false if any child is false; true only if every child is true; otherwise unknown.
- `any`: true if any child is true; false only if every child is false; otherwise unknown.

Every child trace is preserved, including unused OR alternatives. A satisfied OR group exposes its supporting path. The evaluator, checklist and Markdown export follow that path and keep any shared requirement needed elsewhere. Unused alternatives stay visible and do not add gaps.

### 5.3 Blockers and outcomes

Known blockers independently prevent `documented_requirements_satisfied`:

- unresolved applicability,
- blocking review issues,
- unresolved policy sections,
- unsupported/unverified predicates,
- build omissions/reconciliation/audit issues.

Outcomes: `applicability_mismatch`, `documented_requirements_satisfied`, `documentation_gaps_or_contrary_evidence`, `review_required`. Status and outcome are separate: `completed` only means a valid outcome was reached.

### 5.4 Dates and predicates

- Revision date, effective date, service date, observation date, documentation date, and signature date are distinct.
- Never infer an effective date from a revision date, or a service date from today/submission date.
- When a guideline states an effective start or end, the service date must fall within the inclusive bounds. Missing or out-of-period dates on otherwise applicable requests trigger `needs_input`.
- Numeric comparisons check the full value and unit against the original block. A span clipped from `13 mm` cannot support `3 mm`. An unresolved conflict linked from either fact requires review.
- Date predicates require an explicit ISO boundary and label/role.
- Unsupported semantics become blocking review issues.

### 5.5 Policy representation

- Flat `all` / `any` / `criterion` nodes referencing IDs; one root per evaluated path.
- `Policy.paths` identifies named procedure/plan scope; `select_policy_path` projects one path before evidence mapping.
- Local validation rejects duplicate IDs, unknown references, cycles, unreachable nodes, empty groups, and contradictions.
- Unsourced or invented rules are rejected; a source citation is necessary but is **not** proof of semantic support.

## 6. Module map

| Concern | Location |
| --- | --- |
| FastAPI wiring, lifespan, readiness, static UI | `backend/app/main.py` |
| HTTP routes and error envelopes | `backend/app/api/routes.py` |
| Versioned public schemas | `backend/app/schemas/` |
| Native PDF intake/extraction | `backend/app/documents/native.py` |
| Candidate → domain conversion | `backend/app/policies/conversion.py` |
| Section planning, reconciliation, compilation | `backend/app/policies/compiler.py` |
| Compatibility page helpers | `backend/app/policies/pages.py` |
| Citation resolution, predicates, finding validation | `backend/app/evidence/validation.py` |
| Bounded synonym helpers | `backend/app/evidence/synonyms.py` |
| Stage contracts and rendered inputs | `backend/app/assessment/stages.py` |
| Assessment engine | `backend/app/assessment/workflow.py` |
| Standalone document builds | `backend/app/assessment/builds.py` |
| Three-valued evaluation | `backend/app/assessment/rules.py` |
| Markdown export | `backend/app/assessment/export.py` |
| Build limit configuration | `backend/app/assessment/build_config.py` |
| Provider settings | `backend/app/llm/config.py` |
| OpenAI transport adapter | `backend/app/llm/openai_adapter.py` |
| Production stage interpreter | `backend/app/llm/interpreter.py` |
| Versioned prompts | `backend/app/llm/prompts.py` |
| Preflight and experiment CLIs | `backend/app/llm/preflight.py`, `experiment.py` |
| SQLite + content-addressed storage | `backend/app/storage/local.py`, `identity.py` |
| CLI | `backend/app/cli.py` |
| React workspace | `frontend/src/` |
| Saved Playwright journeys | `frontend/e2e/` |
| Test-only fixture server | `tests/e2e/fixture_server.py` |
| One-line launch | `scripts/launch.sh` |

## 7. Storage and identity

- Original upload bytes are preserved and hashed (SHA-256).
- Extraction revisions, run snapshots, build manifests, checkpoints, policy rule sets, and chart interpretations are versioned and immutable.
- Files publish before SQLite metadata; reads verify hashes.
- Cache identity includes source bytes, parser configuration, relevant prompt/schema versions, provider/endpoint/transport/model, inference settings, and upstream artifact identities.
- Policy keys exclude chart/request/annotation/assessment settings; chart keys exclude policy/request/annotation/assessment settings.
- Assessment identity additionally includes the selected request and annotations.
- Only completed validated artifacts are reusable. Rejected/corrupt builds fail closed.
- Same-upload builds coalesce into one active job; duplicate bytes may share blobs while retaining role-scoped document IDs.
- Restart marks unfinished work `interrupted`; it never claims resumption.
- Retry creates a linked attempt and may reuse compatible checkpoints. Rebuild creates a new generation.
- Human approval changes review state only; it does not clear interpretation blockers or imply semantic correctness.

## 8. HTTP surface

From `backend/app/api/routes.py` and the TRD:

| Method/path | Purpose |
| --- | --- |
| `POST /api/documents` | Multipart upload with `role=policy|chart`. |
| `GET /api/documents/{id}` | Metadata and extraction revisions. |
| `GET /api/documents/{id}/file` | Original PDF bytes. |
| `GET /api/documents/{id}/pages/{page}?extraction_id=...` | One extracted page. |
| `POST /api/assessments` | Queue an assessment; 202 + run ID + `Location`. |
| `GET /api/assessments/{id}` | Persisted status/result. |
| `GET /api/assessments/{id}/export?format=json|markdown` | Saved export; 409 if ineligible. |
| `GET /api/policy-rule-sets` | Legacy rule-set registry compatibility. |
| `POST /api/policy-rule-sets/{id}/approve` | Legacy approval compatibility. |
| `POST /api/documents/{id}/builds` | Start standalone preparation. |
| `GET /api/documents/{id}/builds` | Saved build versions. |
| `GET /api/builds/{id}` | Persisted build manifest/result/coverage/usage. |
| `GET /api/builds/{id}/steps/{key}` | Intermediate checkpoint output + receipt. |
| `POST /api/builds/{id}/{retry|rebuild|approve|reject}` | Linked retry/rebuild or review action. |
| `GET /health`, `GET /health/live` | Liveness; no provider call. |
| `GET /health/ready` | Local prerequisites/config only; 503 when not ready. |

Error contract: `error.code`, `message`, `retryable`, optional `stage`/`page`/`document_id`, and corrective `action`, plus a request ID. Typical statuses: 400 malformed syntax, 415 unsupported file type, 422 contract failure, 413 limit exceeded, 404 unknown resource, 409 state conflict, 429 queue full, 503 missing configuration/processing unavailable.

Readiness reports the persisted explicit preflight state but never performs inference. `/health` aliases `/health/live`. Invalid build or workflow limits prevent readiness and the response identifies the setting to fix.

## 9. Provider and configuration

- Direct OpenAI uses backend-only `OPENAI_API_KEY`, explicit `AIRA_MODEL` and the Responses API. The browser never receives the key.
- The [provider settings](model-provider.md#reviewer-configuration) explain compatible endpoints, credentials and when shell settings apply.
- One retry owner: SDK retries disabled; adapter owns bounded attempts. Stage deadlines bound the loop.
- Strict JSON-schema structured output; `store=false`; truncation disabled.
- Invalid structured output or citation-invalid output may receive **one** application repair attempt with unchanged source input.
- Prompt identity is version + instruction/schema digest. Policy reuse keys include only policy prompts; chart reuse keys include only the chart prompt.
- `python -m app.llm.preflight` is an explicit billable/verification action; readiness is not proof of remote access.

## 10. Guardrails and supported input

| Limit | Default |
| --- | --- |
| Upload | 10 MiB |
| Pages | 250 |
| Extracted characters/page | 50,000 |
| Total extracted characters | 2,000,000 |
| Section primary budget | 7,000 UTF-8 bytes (conservative token upper bound) |
| Complete section request/output reservation | 60,000 |
| Adapter output | 4,096 tokens (`AIRA_MAX_OUTPUT_TOKENS`) |
| Build sections | 600 |
| Build worst-case calls | 3,000 |
| Build reserved tokens | 100,000,000 |
| Build duration | 3,600 seconds |
| Pending builds | 4 |
| Assessment rendered input | 200,000 characters |
| Uncached operation reservation | Up to 6 transport/repair attempts |

Native-text boundary: image-only pages, embedded raster images (even decorative), rotation, interactive forms, and vector-only non-text pages are rejected. OCR is **opt-in only** and requires Tesseract. No page may disappear from a completed assessment.

## 11. Frontend behavior

- React SPA with URL state: `/?run=...` and `/?build=...` survive reload.
- Uploads are role-specific; preparation can run for policy or chart alone.
- Build view shows real status/phase, section counts, model/source SHA, saved versions, coverage, issues, intermediate checkpoint links, coverage/source inspection, approve/reject, retry, and rebuild.
- Prepared versions show cited policy requirements or sourced chart facts. An unavailable explicit selection blocks submission until staff select an eligible version or choose automatic preparation.
- The run view polls saved state. A failed status request can reconnect to the same job. The server evaluates the rules.
- Findings show policy and chart citations; missing findings show "Documentation needed" without invented chart citations.
- The source viewer scrolls to the highlighted span and links to the original PDF page. Escape closes the viewer and returns focus to the citation.
- JSON/Markdown exports reflect the saved run, not a rerun.
- Failure cards show the code, stage, document, failed pages, and next action.
- `tests/e2e/fixture_server.py` starts the unconfigured shell on port 8000 and the fixture interpreter on 8001 in separate temporary stores. The interpreter stays in test support.

## 12. Repository inputs and fixtures

- `examples/guidelines/`: two BCBS Florida snapshots (2025-08-15 and 2026-01-01).
- `examples/charts/`: supplied fictional Robert Mitchell chart.
- `examples/synthetic/`: rendered synthetic PDFs for venous and monitoring scenarios.
- `evals/`: hash-pinned development corpus, held-out pair, expected outcomes, policy annotations, source registry, scenario coverage, construction-task ledger.
- `tests/fixtures/pdf/`: native layout, blank, image-only, mixed, encrypted, annotation, vector-only, navigation-link cases.
- `tests/fixtures/long-documents/`: 100- and 200-page native-text fictional guidelines with independently authored gold manifests.
- `tests/support.py`: controlled interpreter helpers.
- `tests/long_support.py`: long-document scripts.
- `tests/e2e/fixture_server.py`: browser-journey interpreter.

The eval corpus is an engineering reference set, not a clinical benchmark. Expectations were authored from sources and reviewed separately; they must not be changed to match model output.

## 13. Verification and observed results

### Local commands

```sh
make install          # uv sync --locked + npm ci
make check            # ruff, format, mypy, pytest, wheel/sdist, frontend lint/type/Vitest/build
make browser-test     # build UI + Playwright shell and journey projects
make dev-api          # uvicorn on 127.0.0.1:8000
make dev-ui           # Vite dev server
./scripts/launch.sh   # one-line reviewer launch on port 8000
```

### December 19, 2026

| Local check | Observed result |
| --- | --- |
| `make check` | 569 Python tests and 29 frontend tests passed. Lint, formatting, type checks, Python packaging and the production UI build passed. |
| `make browser-test` | 2 shell checks and 14 fixture journeys passed in Chromium. |

These runs made no live inference calls. Counts in dated component reports describe those earlier revisions. The [work breakdown](work-breakdown.md#december-19-2026-review-and-regression-checks) records the reviewed commits and test boundaries.

## 14. Current implementation status

| Work package | Status |
| --- | --- |
| WP-01 Foundation | Complete |
| WP-02 Contracts | Complete |
| WP-03 Fixtures | Complete; held-out semantic curation still open |
| WP-04 Native PDF extraction | Complete |
| WP-05 Model feasibility | Blocked by deferred quota; adapter/CLI/controlled tests exist |
| WP-06 Storage | Complete |
| WP-07–WP-09 Domain stages | In progress; controlled conversion/interpreter evidence, live semantic checks open |
| WP-10 Rules/provenance | Complete |
| WP-11 Workflow | In progress; live run open |
| WP-12 HTTP API | Complete |
| WP-13 Review UI | Complete |
| WP-14 Exports | Complete |
| WP-15 Input limits | In progress; parser boundary verified, model token envelope open |
| WP-16 Integrated evaluation | In progress; live semantic report open |
| WP-17 Reviewer setup | In progress; clean-checkout live workflow open |
| WP-18 Release handoff | In progress; design-note draft exists |
| WP-19 Long-document compilation | In progress; runtime/controlled checks delivered, LD-09/LD-10 live acceptance open |

Open release gates: live semantic accuracy, model selection, measured parser+model envelope, A19 clean-checkout live run, A21 rule/edge/exception fidelity and repeatability, held-out pair curation.

## 15. Changes behind the current workflow

- `599a735` and `7ce2717` introduced independent document builds, long-guideline compilation and a cited mismatch stop even when other request fields are unresolved.
- `a92abea` improved recovery for ambiguous model output. A dropped chart statement or missing conflict partner adds a blocking review issue. See the [sample walkthrough](how-the-application-works.md).
- `2b0110a` added scope, citation and conflict checks. Reused versions must have an eligible lineage. Pinned assessments record no new extraction attempts.
- `24da867` added prepared-document source inspection, version and connection recovery, and browser checks for narrow screens.

## 16. Important invariants to preserve

- Do not hard-code the supplied patient, procedure, payer, or coverage rules. New uploads must drive results.
- Do not let processing failures become clinical `missing` findings.
- Do not treat schema-valid JSON or an existing quote as semantic support.
- Do not fuzzy-match fabricated quotes. Resolve exact spans; ambiguity is a failure.
- Do not let evidence for another side, procedure, or time period silently satisfy a requirement.
- Do not ask staff to satisfy every unused OR alternative.
- Do not let a satisfied subset override a known unresolved governing condition.
- Do not publish a partial rule set as complete.
- Do not reuse rejected/corrupt artifacts or rewrite earlier results.
- Do not change reviewed evaluation expectations to match generated output.
- Do not wire the fixture interpreter into `backend/app`.
- Do not commit `.env`, runtime data, private vault material, or credentials.

## 17. Known failure modes / what breaks first

**Guideline changes**
1. Paraphrased or line-spanning quotes fail as `citation_invalid`.
2. Long policies may exceed the output budget (`invalid_output`); raise `AIRA_MAX_OUTPUT_TOKENS`.
3. Unsupported semantics produce `review_required`.
4. Omitted governing conditions can only be caught by annotated evaluation.
5. Layout changes/scans reject the document.
6. Version/applicability ambiguity produces `needs_input`.

**Messy charts**
1. The default parser rejects raster content. Image-only OCR requires an explicit parser configuration and Tesseract.
2. Non-ISO dates leave date predicates at `needs_review`; unreadable dates now request confirmation.
3. Repeated short phrases can be ambiguous citations; longer quotes are needed.
4. The chart must fit one build request including the output reserve. The separate 200,000-character limit applies to rendered assessment inputs.
5. Contradictions, wrong side, and post-cutoff evidence become `conflicting`/`needs_review`, not `met`.

## 18. Where to read what

| Question | Document |
| --- | --- |
| Business outcomes and BR IDs | `docs/requirements/business-requirements.md` |
| Testable behavior, API/error contracts, limits | `docs/requirements/technical-requirements.md` |
| Current design and implementation snapshot | `docs/architecture.md` |
| Package status/dependencies/completion evidence | `docs/work-breakdown.md` |
| Milestones and rationale | `docs/implementation-plan.md` |
| Acceptance cases A01–A21 | `docs/evaluation.md` |
| Schema/contract amendments | `docs/contracts.md` |
| Decisions AD/TD | `docs/decisions.md` |
| Provider boundary | `docs/model-provider.md` |
| Submission argument | `docs/design-note.md` |
| Continuation instructions | `docs/agent-handoff.md` |
| Per-package tasks | `docs/features/` |
| WP-19 design/algorithm | `docs/plans/long-document-rule-compilation.md` |
| Evidence records | `docs/results/` |

## 19. Practical continuation notes

- Before changing behavior, read the owning BR/TR and the relevant feature file.
- For document/build/assessment changes, run the focused tests first, then `make check` and `make browser-test`.
- Keep live evidence separate from controlled/fixture evidence.
- Update the work breakdown only with actual command results and observed output.
- Remaining work includes held-out long-document annotations, live semantic evaluation (LD-09/WP-16), and A19 on a clean checkout once direct OpenAI access is available.
