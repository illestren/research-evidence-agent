# Evaluation

Run:

```bash
pnpm check
pnpm demo
```

Tests use Node's test runner, fictional fixtures, and local HTTP requests. **No live model calls occur in automated tests.** Model-dependent paths use explicitly injected test functions, not a claimed model benchmark.

## Evaluated behaviors

| Area | Checks |
| --- | --- |
| Input boundaries | Duplicate source/requirement IDs, invalid dates, blank documents, malformed HTTP input |
| Retrieval | Matching versus unrelated text, year/type filters, explicit no-evidence responses |
| Provenance | Exact quote offsets, leading whitespace, overlap deduplication, content-version changes |
| Context management | Multi-batch corpus processing, bounded synthesis prompt, disclosed omitted evidence |
| Synthesis contract | No model use in extractive mode, missing provider error, unknown/absent citation rejection |
| Known semantic gap | A real citation does not prove a paraphrase; the result reports entailment as not evaluated |
| CSV analysis | Known means/variance, missing values, quoted fields, group differences, record IDs, fingerprints |
| Invalid data | Nonfinite numbers, formulas, partial numeric strings, missing columns/groups, overflow |
| Grant assistance | Preserved aim/requirements, cited rationale, unmet-input flags, unsupported-topic abstention |
| HTTP interface | Review/analyze/grant paths, error codes, body limit, lifetime model-call cap |

The large-corpus fixture repeats synthetic text to exercise bounded processing. It is **not** evidence of scientific synthesis quality, real-world long-context recall, or broad topic coverage.

The conflicting-study test verifies that evidence from the fictional null-result source is selected. It does not score whether a model correctly understands or expresses disagreement.

## Not measured

- Accuracy, hallucination rate, entailment, or prompt-injection resistance of a live model.
- Literature-search completeness, scientific validity, systematic-review compliance, or bias assessment.
- Real-world institutional use, researcher productivity gains, grant success, or time saved.
- Production latency, throughput, uptime, or multi-tenant security.
- Compatibility with every model or OpenAI-compatible endpoint.

No percentages or productivity improvements are claimed for these unmeasured outcomes.

## Responsible next evaluation

Before research use, assemble a rights-cleared corpus with expert-labelled questions, necessary citations, contradicting findings, and explicit abstention cases. Score retrieval recall separately from citation correctness, semantic entailment, and completeness. Review number fidelity and cherry-picking independently.

If evaluating model mode, record model/provider versions, prompts, corpus/data fingerprints, context budgets, consent for provider transmission, costs, and failures. Treat fixture-based contract tests and real scientific evaluation as different evidence.
