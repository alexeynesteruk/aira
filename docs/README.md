# Aira project documentation

Build a small, working assistant that helps clinic staff assess prior authorization readiness using a patient chart PDF and an insurer guideline PDF. It must work on new documents supplied by reviewers. The implementation direction is a cited evidence checklist using FastAPI, React/TypeScript, and the OpenAI Responses API, with a local one-command launch.

The local reviewer workflow is implemented. Staff can prepare guidelines and charts separately, inspect citations, select saved versions and export a checklist. The [December 19 review](work-breakdown.md#december-19-2026-review-and-regression-checks) passed both local test targets. The [recorded live example](how-the-application-works.md) used an OpenAI-compatible endpoint and stopped at a policy mismatch. Direct OpenAI verification, a matched-case benchmark and release acceptance remain open.

Start with the [reviewer quick start](../README.md#reviewer-quick-start), [requirements](requirements/README.md) or [work breakdown](work-breakdown.md) for implementation status.

## Confirmed requirements

Source: [build case, page 1](sources/Aira_FDE_Build_Case.pdf). The delivery logistics also come from the accompanying assessment email.

| Area | Requirement |
| --- | --- |
| Problem | Reduce staff effort preparing requests and reduce denials caused by missed medical necessity requirements. |
| Setting | A Florida vascular surgery practice; more than half of patients have BCBS Florida coverage. |
| Guideline input | Accept new guidelines as PDF uploads. The example is not a fixed boundary. |
| Patient input | Accept patient chart PDFs, including patients not seen during development. Synthetic examples are allowed. |
| Product | A working, narrow MVP that runs end to end on real inputs. Scope is ours to define. |
| Runtime | A one-line command on the reviewers' machine, tested from a clean checkout. |
| Stack | Any stack. Aira uses Python, FastAPI, React, TypeScript, and SQLite; these are not mandated. |
| Submission | Code as a repository or zip, sent one day before the call. |
| Design note | Explain where judgment lives, what is data versus code, and what breaks first with guideline changes or messy charts. |
| Discussion | A 45-minute call about the reviewers' findings, assumptions, tradeoffs, failures, and how to extend the MVP. |
| Explicit exclusions | Do not spend time on compliance, security, infrastructure, HIPAA, or PHI handling. |

## Chosen MVP

Assess one selected procedure request against one uploaded policy version. Extract scope, retain the policy's logical relationships, match chart evidence, and show a checklist with source-page navigation and unresolved documentation needs. Stop on a known policy mismatch and request clarification when scope is uncertain.

Missing documentation, contrary evidence, conflicting facts, unsupported interpretation, and processing failures remain distinct. A satisfied subset of extracted rules cannot override a known omitted governing condition. Staff resolve uncertainty; the product does not issue an insurer approval or denial.

The supplied chart is a UHC pacemaker request, while the example guideline concerns BCBS Florida vein treatment. That pair is an applicability test. Matched fictional cases and a second policy family are necessary to test the full workflow.

## Business requirements at a glance

Statuses derive from the [work breakdown](work-breakdown.md): **implemented and deterministically verified** (unit/integration/fixture checks), **implemented, live-unverified** (awaiting restored OpenAI quota), or **open**.

| BR | Requirement | Status |
| --- | --- | --- |
| BR-001 | New guideline and chart uploads drive results | implemented and deterministically verified |
| BR-002 | One selected request with relevant side and dates | implemented and deterministically verified |
| BR-003 | Policy applicability gate stops/clarifies mismatches | implemented and deterministically verified |
| BR-004 | Faithful, complete policy requirements (AND/OR, blockers) | compilation and logical checks verified on fixtures, live source fidelity open |
| BR-005 | Distinct evidence states, never conflated with failure | implemented and deterministically verified |
| BR-006 | Inspectable exact policy and chart citations | implemented and deterministically verified |
| BR-007 | Actionable gaps and provenance-preserving clarification | implemented and deterministically verified |
| BR-008 | Saved assessments and versioned exports | implemented and deterministically verified |
| BR-009 | Progress and useful failure recovery | implemented and deterministically verified |
| BR-010 | One-command live reviewer workflow | implemented, live-unverified (quota deferred) |
| BR-011 | Generality and independent evaluation | open — corpus built; live semantic evaluation not run |
| BR-012 | Submission and design discussion | open — [design-note draft](design-note.md) exists |
| BR-013 | Complete 100–200-page guideline preparation and durable independent reuse | 100/200-page fixture builds and reuse verified, live acceptance open |

## Documentation guide

| Document | Purpose |
| --- | --- |
| [Business requirements](requirements/business-requirements.md) | Staff outcomes, stakeholders, scope, business rules, and BR-001–BR-013. |
| [Technical requirements](requirements/technical-requirements.md) | Testable system requirements, API/error contracts, and BR/TR/acceptance traceability. |
| [Implementation plan](implementation-plan.md) | Product scope, decisions, M0–M6 milestones, planned folders, reviewer launch, risks, and delivery. |
| [Work breakdown](work-breakdown.md) | Assignable packages, dependencies, deliverables, owner roles, and completion evidence. |
| [Feature specifications](features/README.md) | One file per package, with business/technical requirements, implementation tasks, acceptance checks, and source references. |
| [Technical design document (TDD)](architecture.md) | Current implementation snapshot, system architecture, component boundaries, runtime diagrams, data model, evidence logic, and storage. |
| [Evaluation](evaluation.md) | Acceptance scenarios, independent expectations, test layers, metrics, and release blockers. |
| [Contract record](contracts.md) | Schema version baseline, contract examples, and verified amendment history. |
| [Decision record](decisions.md) | Architectural and technical decisions (AD/TD), rationale, and status. |
| [Design note](design-note.md) | Submission note: where judgment lives, data vs code, and what breaks first. |
| [Extraction record](results/pdf-extraction.md) | Verified native-PDF intake/extraction behavior, limits, and failures. |
| [Storage record](results/storage.md) | Verified SQLite/immutable-object storage boundary and cache identity. |
| [Rules record](results/rules.md) | Verified pure provenance validation, bounded predicates, and aggregation. |
| [Candidate conversion record](results/candidate-conversion.md) | Verified provider-candidate conversion, date-confirmation semantics, and conversion failure phases. |
| [Workflow record](results/workflow.md) | Controlled-interpreter evidence for the bounded execution engine. |
| [Stage interpreter record](results/stage-interpreter.md) | Production interpreter and CLI slice over mocked transport; no live calls. |
| [HTTP API record](results/http-api.md) | API routes, startup/readiness wiring, and export routes under controlled evidence. |
| [Input limits record](results/input-limits.md) | Declared native-text boundary, parser/API limit evidence, and the open token envelope. |
| [Review UI record](results/review-ui.md) | Saved staff journeys and unit checks over the fixture interpreter. |
| [Independent extraction record](results/independent-extraction.md) | Verified separation of guideline and chart document builds, artifact reuse, and saved-fact mapping. |
| [WP-03 fixture review](reviews/wp03-fixtures.md) | Independent review of the annotated fixture corpus. |
| [Implementation handoff](agent-handoff.md) | Entry point, current boundaries, and evidence rules. |
| [Project notes](project-notes.md) | Module map, runtime limits, commands and verification by revision. |
| [How Aira works](how-the-application-works.md) | Reviewer walkthrough and observations from the October sample run. |
| [Model provider decision](model-provider.md) | OpenAI integration, server-side configuration, and native PDF boundary. |
| [Model feasibility record](results/model-feasibility.md) | Implemented adapter/CLI, controlled checks, observed quota failure, and commands to resume live validation. |
| [Long-document feature](features/19-long-document-rule-compilation.md) | BR-013/TR-019/WP-19/A21, LD-01–LD-10 tasks, and LD-AC01–LD-AC12 acceptance. |
| [Long-document implementation plan](plans/long-document-rule-compilation.md) | Target contracts, structural extraction/reconciliation algorithm, failure/reuse semantics, execution slices, and delivery checks. |
| [WP-19 specification record](results/wp19-specification.md) | Historical baseline failures before implementation. |
| [WP-19 implementation record](results/wp19-implementation.md) | Delivered document compilation, controlled checks and open evaluation work. |
| [Long-document research log](research/long-document-rule-extraction.md) | Dated primary-source findings, Aira-specific decisions, limitations, and next experiments. |
| [Online implementation research](research.md) | Reddit workflow observations, public implementations, PDF tooling, and design tradeoffs. |
| [Document exploration](exploration.md) | Sample mismatch, source evidence, chronology conflicts, and extraction risks. |
| [Guideline provenance](../examples/guidelines/README.md) | Two exact policy snapshots, hashes, and observed differences. |

The Obsidian review informs engineering practices such as versioned prompts, independent test expectations, source verification, and honest failure reporting. Its detailed private source register stays in the vault. The active provider boundary is recorded in the model decision.

## Remaining verification

The [WP-19 implementation record](results/wp19-implementation.md#remaining-acceptance) lists the remaining work. Complete the independent annotations for tables, footnotes and held-out guidelines. Once direct OpenAI quota is available, compare candidate models, measure input and output budgets and check rule, exception and citation accuracy on matched cases. Run the [A19 and A21 acceptance scenarios](evaluation.md#required-scenarios) from a clean checkout. Keep fixture results, individual live observations and benchmark results separate.
