# WP-15 input support boundary and limit evidence

The original parser and API checks ran October 18, 2026. [WP-15](../work-breakdown.md#wp-15-ocr-and-input-envelope) covers supported inputs. The [current build limits](wp19-implementation.md#configuration-and-supported-envelope) and [December review](../work-breakdown.md#december-19-2026-review-and-regression-checks) supplement that baseline. Measuring reliable model budgets remains open.

## Declared native-text boundary

The default configuration accepts native-text PDFs. Raster content of any kind — scans, decorative logos, images beside usable text — makes a page `needs_ocr` or `unusable`; mixed pages stay inventoried and failed/blank pages cannot disappear from a completed assessment. The full rejection matrix (signature, encryption, malformed structure, unsupported annotations, rotation, vector-only content, unusable text accounting) is recorded in [pdf-extraction.md](pdf-extraction.md); page accounting, table/row/column preservation, and adjacent-page continuity are verified there on the supplied chart and policy snapshots plus the controlled fixture corpus.

## Limit enforcement

Parser limits are configured in `NativePdfConfig` and enforced at intake:

| Limit | Configured | Response |
| --- | --- | --- |
| Upload bytes | `max_bytes` (read bounded at `max_bytes + 1`) | 413 `unsupported_input` naming the byte limit |
| Page count | `max_pages` | explicit page-limit rejection |
| Page characters | `max_characters_per_page` | explicit unusable-page record |
| Table cells / gap splitting | table strategy bounds | per `NativePdfConfig` |

API-level evidence: `tests/integration/test_api.py` exercises 415 non-PDF, 422 truncated/malformed, 422 encrypted, 422 bad role, 422 missing file, and 413 oversize responses ([HTTP API record](http-api.md)); `tests/integration/test_documents.py` exercises the parser-level blank/mixed/annotated/vector cases.

## Rendered stage-input guardrail

The assessment workflow caps rendered input at 200,000 characters per stage. The [October workflow record](workflow.md) measured an earlier packet format. The current document build service budgets the entire chart request and each guideline request separately. Its default limit counts UTF-8 input bytes plus the output token reserve against 60,000. This conservative guardrail does not measure model token usage.

## OCR and remaining measurements

- The default parser rejects `needs_ocr` pages. An explicitly configured parser can run Tesseract on image-only pages. The standard launcher leaves OCR disabled.
- Live measurements must establish usable input sizes and whether the default 4,096 output tokens suffice per stage. The [sample run](../how-the-application-works.md) used a larger budget on a compatible endpoint.

## Before enabling OCR by default

Measure the frequency of rejected scans, assess recognition errors against independently reviewed text and verify page-level citations. Prefer a native-text export when available.
