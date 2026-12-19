# Aira prior authorization assistant

Take-home project for Aira's Forward Deployed Engineer assessment. The intended product helps clinic staff compare patient chart evidence with an uploaded insurer guideline and identify gaps before submitting a prior authorization request.

The FastAPI/React workspace, strict domain contracts, independently reviewed fixtures, and a local verification suite are implemented. Native PDF extraction, versioned local storage, pure provenance/rule evaluation, provider-candidate conversion, the assessment workflow engine, the OpenAI stage interpreter, the HTTP source API, exports, and the staff review UI are implemented and tested, tracked in the [work breakdown](docs/work-breakdown.md). The [recorded run](docs/how-the-application-works.md) used an OpenAI-compatible endpoint and stopped at a policy mismatch. The [latest local checks](docs/work-breakdown.md#december-19-2026-review-and-regression-checks) used controlled inputs. A matched-case benchmark and direct OpenAI verification remain open.

## Development

Prerequisites: Python 3.13 (uv can install it), uv 0.12.19, Node 24, and npm. From the repository root:

```sh
make install
make check
```

Start `make dev-api` and `make dev-ui` in separate terminals, then open http://localhost:5173. Alternatively, `npm --prefix frontend run build` followed by `make dev-api` serves the built UI at http://localhost:8000. `/health` and `/health/live` report liveness. `/health/ready` returns 503 if storage, provider configuration, worker settings or processing are unavailable. Readiness makes no inference calls. The application stores its data under `AIRA_DATA_DIR`, defaulting to `data/app`; the `/api` routes accept document uploads, standalone document preparation (build, retry, rebuild, approve, reject), assessment submissions, status polling, source pages, and exports. Submitting an assessment makes billable model calls. The first read of the sample guideline takes tens of minutes; a later assessment reuses the saved rule set.

Run the saved Chromium tests after installing the browser:

```sh
cd frontend && npx playwright install chromium && cd ..
make browser-test
```

`make check` runs Python lint/format/type checks, pytest, wheel/sdist builds, frontend lint/type checks, Vitest, and a production UI build. Tests must pass before each implementation package is marked complete. Store `OPENAI_API_KEY` and an explicit `AIRA_MODEL` in an ignored `.env` file using `.env.example`; never commit credentials.

## Reviewer quick start

Prerequisites: uv and Node 24/npm. The app can boot without credentials. Direct OpenAI assessments require a server-side key and model. See [compatible endpoint settings](docs/model-provider.md#reviewer-configuration) for other configurations.

1. For a new installation, run `cp .env.example .env`. Edit the active settings at the top of `.env` and set `OPENAI_API_KEY` and `AIRA_MODEL` for direct OpenAI. For Gemini or another compatible endpoint, see [Model providers](#model-providers).
2. `./scripts/launch.sh` — installs locked dependencies, builds the UI, and serves everything at http://localhost:8000.
3. Optionally verify model access once: `uv run --project backend python -m app.llm.preflight` — it writes the verification record into the data directory, so readiness reports it. To list accessible models from an OpenAI-compatible endpoint without billable calls, run `uv run --project backend python -m app.llm.preflight --list-models`.
4. Upload a policy and use **Prepare document** to build its reusable rule set without a chart. Inspect coverage, extraction steps, issues, and saved versions. Prepare a chart independently, or let **Start assessment** prepare both automatically. Open **Policy requirements** or **Sourced chart facts** to inspect individual citations. Select saved versions, fill optional request metadata, and assess. If a status request fails, retry the status check to reconnect to the same job. Results retain their exact build IDs and export JSON or Markdown.

Synthetic fictional PDFs for development cases live in [examples/synthetic](examples/synthetic/README.md).

Application data persists under `data/app` (overridable with `AIRA_DATA_DIR`). Intake accepts native-text PDFs up to 10 MiB / 250 pages and 2,000,000 extracted characters; each call/build also has explicit budgets. Controlled tests complete 100/200-page fictional guidelines; this does not establish live model quality on arbitrary documents. Image-only pages fail explicitly by default. OCR is an opt-in parser configuration requiring Tesseract. Password-protected, unsupported annotated, rotated, or fillable-form inputs fail rather than silently lose content. On first run without credentials the UI explains the missing configuration and stays usable for uploads. Readiness never claims verified model access until preflight has recorded it.

Run `make browser-test` to build the UI and replay the saved staff journeys without credentials. With ports 8000 and 8001 free, Playwright starts an unconfigured app and a labeled fixture server in separate temporary data directories. A local server already running on port 8000 can still serve the read-only shell checks.

## Model experiment

Prepare an isolated development-text experiment without API calls:

```sh
uv run --project backend python -m app.llm.experiment --case venous_matched --stage scope
```

The output under ignored `data/model-experiments/` contains the prompt, schema, page-tagged inputs, and source hashes. `python -m app.llm.preflight` (through `uv run --project backend`) explicitly tests access; add `--live` to the experiment command to make a billable stage call. No health endpoint or CI job invokes inference. See the [feasibility record](docs/results/model-feasibility.md) for observed failures, comparison commands, and validation limits.

The workflow CLI runs a full assessment over real PDFs through the production interpreter:

```bash
uv run --project backend python -m app.cli assess \
  --policy examples/guidelines/bcbs_fl_02-33000-31_2025-08-15.pdf \
  --chart examples/charts/robert_mitchell_chart_final.pdf \
  --data-dir data/cli
```

It makes billable model calls. Run it only with a configured key and model. The first guideline preparation takes tens of minutes. `run.json`, `export.json`, and `checklist.md` land under `data/cli/exports/` (see the [stage interpreter record](docs/results/stage-interpreter.md)).

## Verification

Verification is local. There is no hosted CI.

```sh
make check         # ruff, format, mypy, pytest, wheel/sdist, frontend lint/type/Vitest/build
make browser-test  # saved Playwright journeys against the built UI
```

Both targets run with no model credentials and make no live inference calls. `make check` must pass before each implementation package is marked complete.

The [sample chart](examples/charts/robert_mitchell_chart_final.pdf) requests a pacemaker. The [sample guideline](examples/guidelines/bcbs_fl_02-33000-31_2025-08-15.pdf) covers vein procedures. The recorded live run correctly stopped at a mismatch before scoring any requirements.

## Long-document preparation

The [WP-19 implementation](docs/results/wp19-implementation.md) uses full-source structural chunks, immutable section outputs, bounded group reconciliation, a final scope merge when needed, source-coverage audits, and deterministic graph compilation. Saved guideline rules and chart facts are independent. A new patient or changed request reuses the policy build; a changed policy reuses chart facts. Failed builds retain completed checkpoints for linked retry. Rebuild creates a new version; it does not replace a saved assessment.

Chart preparation must fit one request. `AIRA_BUILD_INPUT_TOKENS` defaults to 60,000 and counts UTF-8 input bytes, schema and instruction overhead, and reserved output tokens. Oversized charts fail with `unsupported_input` without truncation. Check the model's context limit before raising this budget.

Standalone CLI preparation uses the same service and adapter:

```sh
uv run --project backend python -m app.cli prepare --role policy --document path/to/guideline.pdf --data-dir data/cli
```

Use `--role chart` for chart facts. These are billable operations. The [feature](docs/features/19-long-document-rule-compilation.md), [implementation plan](docs/plans/long-document-rule-compilation.md), and [research log](docs/research/long-document-rule-extraction.md) describe the design, tasks, and remaining live release gates. Unsupported exceptions, unresolved references, and audit discrepancies block readiness; approval does not remove those blockers. A build's source coverage is a processing ledger, not a semantic-completeness certificate.

## Model providers

Direct OpenAI uses the Responses API. Set the model and key on the server and leave the base URL unset. The [provider guide](docs/model-provider.md#reviewer-configuration) covers authentication, transport and environment precedence.

For Gemini, edit the active settings in your local `.env` file using the [template](.env.example) as a guide. Set `OPENAI_API_KEY` to the key for that endpoint, then use the following values in `.env`. Check for exported shell variables that could override the key or model.

```dotenv
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
AIRA_LLM_BACKEND=openai_compatible
AIRA_MODEL=gemini-2.5-flash
```

This example selects chat completions and omits the LiteLLM-specific timeout field. It illustrates routing only. Model availability and accuracy require separate live verification. The commented timeout and output settings in the template come from the [recorded sample run](docs/how-the-application-works.md) on a different endpoint.

## Project documentation

- [Project documentation](docs/README.md)
- [Business requirements document](docs/requirements/business-requirements.md)
- [Technical requirements document](docs/requirements/technical-requirements.md)
- [Implementation plan and milestones](docs/implementation-plan.md)
- [Work breakdown and dependencies](docs/work-breakdown.md)
- [Feature list and individual specifications](docs/features/README.md)
- [Technical design document (TDD) and architecture](docs/architecture.md)
- [Evaluation and release checks](docs/evaluation.md)
- [Decision record](docs/decisions.md)
- [Design note](docs/design-note.md)
- [HTTP API, stage interpreter, workflow, and input-limit records](docs/README.md#documentation-guide)
- [Review UI journeys record](docs/results/review-ui.md)
- [OpenAI integration and feasibility record](docs/results/model-feasibility.md)
- [Initial document exploration](docs/exploration.md)
- [Implementation research and recommendation](docs/research.md)
- [Assessment brief](docs/sources/Aira_FDE_Build_Case.pdf)
- [Supplied fictional patient chart](examples/charts/robert_mitchell_chart_final.pdf)
- [Guideline snapshots and provenance](examples/guidelines/README.md)

## Current structure

```text
backend/                     FastAPI application and locked Python dependencies
  app/api/                   HTTP routes, error envelopes, request IDs, readiness
  app/assessment/            Workflow engine, stage-input renderer, rules, Markdown export
  app/documents/             Native PDF intake, extraction, and source spans
  app/evidence/              Citation validation, bounded predicates, finding checks
  app/llm/                   OpenAI adapter, stage interpreter, prompts, preflight, experiment CLI
  app/policies/              Provider-candidate conversion to validated domain records
  app/schemas/               Versioned domain, request, provider, and API contracts
  app/storage/               SQLite metadata, immutable objects, artifact reuse, policy rule sets
frontend/                    React/TypeScript UI, unit tests, and saved browser tests
tests/                       Backend unit/integration tests and fixture contracts
evals/                       Development/reserved case inputs and expected outcomes
scripts/                     One-line launch script and development entry points
.github/workflows/ci.yml    Workflow definition retained for reference. Verification runs locally.
docs/
  README.md                  Requirements and documentation guide
  requirements/
    README.md                Document ownership and traceability
    business-requirements.md Staff outcomes, scope, and business rules
    technical-requirements.md System and interface requirements
  implementation-plan.md     Scope, milestones, repository structure, delivery
  work-breakdown.md          Packages, dependencies, and completion evidence
  features/
    README.md                Feature index and start order
    01-*.md ... 19-*.md       Individual requirements, tasks, and acceptance
  architecture.md            TDD, implemented boundaries, lifecycle, evidence logic
  contracts.md               Schema contract record and amendment history
  evaluation.md              Acceptance scenarios and release gates
  model-provider.md          OpenAI selection and validation status
  decisions.md               Architectural and technical decision record
  design-note.md             Submission note
  agent-handoff.md           Implementation handoff and current boundaries
  exploration.md             Findings from the supplied documents
  research.md                Online research and proposed implementation
  plans/                     Long-document execution plan
  research/                  Dated long-document research log
  results/                   Verification records for implemented packages
  reviews/                   Independent reviews of shared inputs
  sources/                   Original assessment materials
examples/
  charts/                    Supplied fictional chart and future synthetic inputs
  guidelines/                Versioned BCBS Florida policy snapshots
```

The [work breakdown](docs/work-breakdown.md) tracks completion evidence. WP-01–WP-04, WP-06, WP-10, and WP-12–WP-14 are complete; WP-07–WP-09/WP-11/WP-15–WP-17 and WP-19 are in progress behind the live-quota boundary; WP-18 is in progress with its design-note draft. Submission requires the working live product, a one-line launch command verified on a clean checkout, and the design note. Code must reach the reviewers one day before the call.
