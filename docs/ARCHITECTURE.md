# Architecture and decisions

## One evidence ledger, two evidence types

Documents and calculated dataset findings share an evidence ledger. A model can reference only IDs selected into its own synthesis context, never arbitrary IDs elsewhere in the corpus.

Document provenance includes the document ID, chunk ID, quote, and exact start/end positions in the original text. Chunk IDs incorporate the document content hash and boundaries. Corpus fingerprints include validated document text and metadata.

Dataset provenance includes a hash of the exact CSV input, the selected column, and logical record numbers. Group findings derive from the same validated dataset analysis and identify the grouping variable and label in their quoted JSON. Their locator references the complete included-record set, not only records in that group; the label and original CSV are needed to reconstruct the group.

The API does not store documents. Clients must retain original inputs if they need to resolve citations later.

## Context management

1. Validate corpus sizes and metadata, then apply study/year filters.
2. Chunk eligible documents into 1,200-character windows with 120-character overlap.
3. Compute a local BM25 relevance baseline against the question.
4. Process all chunks in local map batches bounded to `contextChars - 1000`.
5. Keep up to two query-matching complete sentences per chunk, at most 650 characters each. Deduplicate overlapping source spans.
6. Add computed dataset findings when supplied.
7. Reduce evidence source-diversely, checking the actual serialized synthesis input, including the system instruction, after each candidate.
8. Include at most 12 evidence entries. Default output quotes up to eight entries; the optional model returns at most eight cited claims.
9. Return the selected evidence, literature metadata, context metrics, and omission count.

`synthesisInputChars` counts the application system text and JSON user prompt. It is **not a token count**, provider message-encoding size, output allowance, or a guarantee for arbitrary tokenizer/model limits. For unusual models, lower the character budget and separately enforce provider token limits.

A corpus can exceed one synthesis context because source scanning and extraction happen in bounded stages. This is not equivalent to giving the full corpus to a long-context model or performing model-based map/reduce over every paper. The optional model performs reasoning only over the reduced evidence.

## Explicit compromises

- Fixed character chunks are easy to inspect but can miss sentences crossing boundaries. Very long sentences are excluded.
- Exact sentence matching protects source offsets, not recall. Lexical scoring misses synonyms and does not reliably understand negation.
- Source diversity reduces domination by a single paper but is not evidence-quality weighting.
- Study type is supplied metadata, not a quality appraisal or verified study classification.
- Retrieval can surface contradictory sources, but the system does not establish that every contradiction was detected.
- Requirement matching operates on selected review evidence. A missing match may mean a retrieval miss, not an absent fact.
- Identical inputs yield repeatable extractive results under the same Node/runtime version. Sentence segmentation can vary across runtime language-data versions.

## Model boundary

The model receives a JSON object containing a question and selected evidence entries. It has no file, browser, database, shell, grant-submission, or external-search tools.

Responses must fit a strict schema. Claims without IDs and claims citing an ID outside the selected context are rejected. Invalid output is never silently replaced with another mode.

The validator intentionally does not pretend to solve semantic entailment. A false paraphrase can cite a real passage. Such output is labelled for review; the evaluation suite contains an explicit test documenting that boundary.

## Structured data

CSV numbers are parsed strictly, rather than using permissive `parseFloat`. Empty values, `NA`, and `N/A` are missing. Scientific notation is accepted when finite; formulas, infinite values, inconsistent rows, duplicate headers, and numerical overflow are rejected.

Means and sample variances use an incremental algorithm. Single-observation standard deviation is null. Two-group comparisons subtract the second encountered group mean from the first; they do not run significance tests or adjust confounding.

## Production work deliberately outside this repository

Authenticated tenancy, durable corpus storage, provenance access control, token-aware distributed execution, document extraction/OCR, scholarly database connectors, embedding retrieval, semantic entailment evaluation, data governance, institutional approvals, and sponsor submission systems are not implemented.
