# Research Evidence Agent

A research-support portfolio project combining **corpus-grounded literature review, reproducible CSV analysis, and grant-drafting assistance**.

This is a working **TypeScript CLI and local HTTP API**, not a prompt collection or hosted dashboard. The default extractive workflow runs without an API key. An optional model adapter produces cited synthesis from a bounded evidence context.

**All bundled documents, observations, and funding requirements are explicitly fictional.** They are not published research and must not be cited as real studies.

## Quick start

Requires Node.js 24+ and pnpm 10.

```bash
git clone https://github.com/illestren/research-evidence-agent.git
cd research-evidence-agent
pnpm install --frozen-lockfile
pnpm demo
pnpm check
```

The demo performs a literature review, adds calculated CSV findings, and produces a grant-support draft. It makes **zero model calls** unless you explicitly add `--ai`.

### What reviewers can inspect

| Capability | Working implementation |
| --- | --- |
| Literature review | Source metadata table, lexical BM25 ranking, exact quoted evidence, study/year filters |
| Corpus grounding | Stable chunk IDs, source offsets, corpus fingerprints, evidence-ID validation |
| Context management | Bounded local map batches, source-diverse evidence reduction, explicit omission accounting |
| Structured augmentation | CSV summary/group statistics added to the same evidence ledger |
| Grant support | Draft aim/rationale, cited support, funding-requirement triage, missing-input checklist |
| Evaluation | Automated citation, boundary, abstention, numerical, and HTTP tests |
| Safety | No browser/tools for the model, no grant submission, local-only default binding, bounded inputs and model calls |

## Try each workflow

### Literature review

```bash
pnpm cli review examples/corpus.json "What evidence links peer mentoring and engagement?"
```

The JSON result includes:

- `claims`: exact excerpts in extractive mode; model prose only when requested.
- `citations`: document IDs, chunk IDs, exact quotes, and character offsets.
- `literatureTable`: metadata, matching-passage counts, and inclusion in synthesis context.
- `coverage`: documents scanned, map batches, context usage, and omitted evidence.
- `limitations`: explicit methodological and system limitations.

No relevant passage means `insufficient_evidence`, not an invented answer.

### Reproducible data analysis

```bash
pnpm cli analyze examples/observations.csv engagement_score group
```

The fictional sample has six observed scores and one missing score:

| Result | Value |
| --- | --- |
| Overall mean | 7 |
| Mentoring mean | 8 |
| Comparison mean | 6 |
| Mean difference, first minus second | 2 |

Statistics include observation count, sample standard deviation, minimum, maximum, logical record references, and a SHA-256 dataset fingerprint. Missing values are counted, never imputed. Differences are **descriptive**, not causal estimates or significance tests.

To augment a review with these statistics, pass `dataset: {csv, column, groupBy}` to `/review`, or inspect the integrated demo.

### Grant support

```bash
pnpm cli grant examples/corpus.json examples/funding.json \
  "Study peer mentoring and student engagement while examining measurement limitations."
```

The draft includes a proposed aim, an evidence-linked rationale, an approach scaffold, and a requirement matrix. Matching is explicitly **candidate-evidence triage**, not verified compliance. Budgets, investigator credentials, eligibility, timelines, and ethics approvals remain missing inputs rather than fabricated answers.

Nothing is submitted to a sponsor.

## Optional model-backed synthesis

Set environment variables in your shell, or copy `.env.example` to `.env` and load it with your preferred environment loader. The application **does not automatically read `.env` files**.

- `OPENAI_API_KEY`: your provider credential; never commit it.
- `OPENAI_BASE_URL`: optional OpenAI-compatible endpoint.
- `OPENAI_MODEL`: defaults to `gpt-5.4-mini`; choose a model supported by your provider.

Then:

```bash
pnpm cli review examples/corpus.json "Compare the mentoring engagement evidence" --ai
```

Model mode sends selected source excerpts and any selected dataset findings to that provider. It can incur usage charges. It requires JSON-object responses and support for `max_completion_tokens`; compatibility with every third-party endpoint is not guaranteed.

Missing configuration, provider failure, invalid structure, and fabricated evidence IDs fail explicitly. There is no simulated model output or silent extractive fallback.

**Important:** Citation validation proves that a referenced evidence entry exists. It does **not** prove that a paraphrase is entailed, scientifically valid, complete, or free of bias. Model claims carry `semanticEntailment: "not_evaluated"` and require human review.

## Local API

```bash
pnpm dev
```

Defaults to `http://127.0.0.1:3000`. There is no authentication: do not expose this demo publicly.

| Method | Path | Input |
| --- | --- | --- |
| GET | `/health` | None |
| POST | `/review` | `question`, `documents`, optional `dataset`, `minYear`, `studyType`, `contextChars`, `mode` |
| POST | `/analyze` | `csv`, `column`, optional `groupBy` |
| POST | `/grant` | `aim`, `funding`, `documents`, optional `dataset`, `mode` |

```bash
node --input-type=module -e '
  import fs from "node:fs";
  const response = await fetch("http://127.0.0.1:3000/review", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({
      question: "Compare peer mentoring engagement findings",
      documents: JSON.parse(fs.readFileSync("examples/corpus.json", "utf8"))
    })
  });
  console.log(JSON.stringify(await response.json(), null, 2));
'
```

Inputs and outputs are request-local; the API creates no database or persistent corpus. Model attempts are capped at 20 per process. HTTP errors are explicit: `400` invalid input, `413` oversized body, `502` unavailable/invalid model synthesis, `404` unknown route.

## Supply your own corpus

Use an array of `{id, title, year, studyType, text}` objects; see `examples/corpus.json`. IDs must be unique. Study types are `trial`, `observational`, `review`, or `other`. Source offsets use JavaScript UTF-16 character indices into the **exact supplied text**.

Limits: 50 documents, 120,000 characters per document, one million corpus characters, and a 4,000–24,000-character synthesis context. CSVs allow 10,000 data records and 30 groups.

This version accepts **plain source text in JSON**, not binary PDFs, OCR, publisher URLs, or bibliographic API searches. Extract text separately and verify its accuracy and reuse rights before ingestion.

## Architecture

```mermaid
flowchart TD
  A[Validated text corpus] --> B[Versioned overlapping chunks]
  B --> C[BM25 ranking and bounded local map batches]
  C --> D[Exact sentence evidence ledger]
  E[CSV records] --> F[Deterministic descriptive statistics]
  F --> D
  D --> G[Source-diverse bounded evidence reduction]
  G --> H[Extractive output OR optional model synthesis]
  H --> I[Schema and citation-ID validation]
  I --> J[Review with provenance and coverage]
  J --> K[Grant draft and requirement triage]
  K --> L[Researcher review; never automatic submission]
```

The map stage is deterministic extraction, **not model reasoning over every full paper**. The optional model sees only selected evidence. This trades semantic recall for transparent, bounded processing; omissions are reported. BM25 is a local lexical baseline, not semantic embeddings or a vector database.

## Repository guide

```text
src/corpus.ts       Chunking, BM25, bounded batching
src/statistics.ts   CSV validation and reproducible statistics
src/review.ts       Evidence ledger, context reduction, grounding checks
src/grant.ts        Cited drafting and requirement triage
src/provider.ts    Optional model adapter
src/api.ts          Local HTTP interface and input/error controls
src/cli.ts          Demo and command-line workflows
tests/             Deterministic and local HTTP evaluations
examples/          Fictional research, observations, and funding requirements
docs/              Design decisions, evaluation boundaries, safety notes
```

Read [Architecture](docs/ARCHITECTURE.md), [Evaluation](docs/EVALUATION.md), and [Security and responsible use](docs/SECURITY.md) for tradeoffs and limitations.
