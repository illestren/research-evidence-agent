import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CorpusSchema, digest, GroundingError, type ResearchDocument } from "../src/domain.js";
import { boundedBatches, chunksFor, rankChunks } from "../src/corpus.js";
import { review, SYNTHESIS_SYSTEM, validateClaims } from "../src/review.js";
import { draftGrant } from "../src/grant.js";

const documents: ResearchDocument[] = JSON.parse(await readFile(new URL("../examples/corpus.json", import.meta.url), "utf8"));
const question = "peer mentoring student engagement";
const funding = JSON.parse(await readFile(new URL("../examples/funding.json", import.meta.url), "utf8"));

test("duplicate document IDs are rejected", () => {
  assert.throws(() => CorpusSchema.parse([documents[0], documents[0]]));
});
test("invalid dates and blank documents are rejected", () => {
  assert.throws(() => CorpusSchema.parse([{ ...documents[0], year: 9999 }]));
  assert.throws(() => CorpusSchema.parse([{ ...documents[0], text: " ".repeat(30) }]));
});
test("chunks exactly match source offsets and overlap", () => {
  const doc = { ...documents[0], text: documents[0].text.repeat(5) };
  const chunks = chunksFor([doc]);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.equal(chunk.text, doc.text.slice(chunk.start, chunk.end));
  assert.equal(chunks[1].start, chunks[0].end - 120);
});
test("invalid chunk bounds are rejected", () => {
  assert.throws(() => chunksFor(documents, 500, 500));
  assert.throws(() => chunksFor(documents, 500, -1));
});
test("source changes invalidate chunk IDs", () => {
  assert.notEqual(chunksFor(documents)[0].id, chunksFor([{ ...documents[0], text: documents[0].text + " Updated." }])[0].id);
});
test("BM25 prioritizes matching passages over unrelated text", () => {
  const other = { ...documents[0], id: "OTHER", title: "Geology", text: "Rock strata form sedimentary layers over extended geological periods." };
  const ranked = rankChunks(chunksFor([other, documents[0]]), question);
  assert.equal(ranked[0].chunk.sourceId, documents[0].id);
  assert.equal(ranked.at(-1)!.score, 0);
});
test("batching respects its bound and rejects oversized items", () => {
  assert.deepEqual(boundedBatches(["abc", "def", "g"], 6, s => s), [["abc", "def"], ["g"]]);
  assert.throws(() => boundedBatches(["1234567"], 6, s => s));
});
test("extractive claims have exact source quotes and valid offsets", async () => {
  const result = await review({ documents, question });
  assert.ok(result.claims.length >= 3);
  for (const claim of result.claims) {
    assert.equal(claim.semanticEntailment, "verbatim_excerpt");
    for (const citation of claim.citations) {
      const doc = documents.find(d => d.id === citation.sourceId)!;
      assert.equal(citation.quote, doc.text.slice(citation.locator.start, citation.locator.end));
      assert.equal(claim.statement, citation.quote);
    }
  }
});
test("leading source whitespace is preserved for citation offsets", async () => {
  const doc = { ...documents[0], text: "   \n" + documents[0].text + "\n " };
  const result = await review({ documents: [doc], question });
  assert.ok(result.evidence.length > 0);
  for (const evidence of result.evidence)
    assert.equal(evidence.quote, doc.text.slice(evidence.locator.start, evidence.locator.end));
});
test("overlapping chunks do not duplicate an evidence span", async () => {
  const doc = { ...documents[0], text: `${"Neutral filler sentence for background. ".repeat(22)}Peer mentoring improves engagement in this fictional example. ${"More background detail. ".repeat(35)}` };
  const result = await review({ documents: [doc], question });
  const spans = result.evidence.map(e => `${e.sourceId}:${e.locator.start}:${e.locator.end}`);
  assert.equal(spans.length, new Set(spans).size);
});
test("year and study-type filters are enforced", async () => {
  const result = await review({ documents, question, minYear: 2025, studyType: "trial" });
  assert.equal(result.coverage.eligibleDocuments, 2);
  assert.ok(result.literatureTable.every(d => d.year >= 2025 && d.studyType === "trial"));
});
test("unmatched questions abstain instead of generating answers", async () => {
  const result = await review({ documents, question: "quasar magnetohydrodynamics" });
  assert.equal(result.status, "insufficient_evidence");
  assert.equal(result.claims.length, 0);
});
test("filters yielding no documents are an explicit insufficient-evidence result", async () => {
  const result = await review({ documents, question, minYear: 2099 });
  assert.equal(result.status, "insufficient_evidence");
  assert.equal(result.coverage.scannedChunks, 0);
});
test("source-diverse selection retains the fictional conflicting study", async () => {
  const result = await review({ documents, question });
  assert.ok(result.evidence.some(e => e.sourceId === "SYNTH-NULL"));
  assert.equal(result.literatureTable.length, 3);
});
test("corpus larger than one context is mapped in multiple bounded batches", async () => {
  const large = documents.map(d => ({ ...d, text: (d.text + "\n").repeat(30) }));
  const result = await review({ documents: large, question, contextChars: 4000 });
  assert.ok(result.coverage.mapBatches > 1);
  assert.ok(result.coverage.scannedChunks > 10);
  assert.ok(result.coverage.omittedEvidence > 0);
  assert.ok(result.coverage.synthesisInputChars <= 4000);
  assert.ok(result.limitations.some(l => l.includes("omitted")));
});
test("model is not called in extractive mode", async () => {
  await review({ documents, question }, async () => { throw new Error("Must not run"); });
});
test("model mode fails explicitly without a provider", async () => {
  await assert.rejects(review({ documents, question, mode: "model" }), GroundingError);
});
test("model prompt is bounded and every returned citation resolves", async () => {
  let chars = 0;
  const result = await review({ documents, question, mode: "model", contextChars: 4000 }, async prompt => {
    chars = prompt.length + SYNTHESIS_SYSTEM.length;
    const input = JSON.parse(prompt);
    return { claims: [{ statement: "The supplied findings differ and require review.", evidenceIds: [input.evidence[0].id] }], limitations: ["Synthetic data only."] };
  });
  assert.ok(chars <= 4000);
  assert.equal(result.claims[0].citations.length, 1);
  assert.equal(result.claims[0].semanticEntailment, "not_evaluated");
});
test("fabricated citation IDs fail closed", async () => {
  await assert.rejects(review({ documents, question, mode: "model" }, async () => ({
    claims: [{ statement: "Unsupported claim.", evidenceIds: ["FAKE-DOI"] }], limitations: [],
  })), /outside its supplied context/);
});
test("uncited claims and extra structured fields are rejected", () => {
  assert.throws(() => validateClaims({ claims: [{ statement: "No citation", evidenceIds: [] }], limitations: [] }, []));
  assert.throws(() => validateClaims({ claims: [], limitations: [], invented: true }, []));
});
test("a valid citation alone does not prove semantic support", async () => {
  const result = await review({ documents, question, mode: "model" }, async prompt => ({
    claims: [{ statement: "A deliberately unsupported paraphrase.", evidenceIds: [JSON.parse(prompt).evidence[0].id] }], limitations: [],
  }));
  assert.equal(result.claims[0].semanticEntailment, "not_evaluated");
  assert.ok(result.limitations.some(l => l.includes("not scientific validity")));
});
test("corpus fingerprints are repeatable and change with source content", async () => {
  const a = await review({ documents, question });
  const b = await review({ documents, question });
  const c = await review({ documents: [{ ...documents[0], text: documents[0].text + " Revision." }], question });
  assert.equal(a.corpusHash, b.corpusHash);
  assert.notEqual(a.corpusHash, c.corpusHash);
});
test("CSV augmentation uses calculated values and traceable dataset hashes", async () => {
  const csv = "group,score\nA,2\nA,4\nB,6\nB,8";
  const result = await review({ documents, question, dataset: { csv, column: "score", groupBy: "group" } });
  assert.equal(result.analysis!.summary.mean, 5);
  assert.ok(result.evidence.some(e => e.kind === "dataset" && e.locator.datasetHash === digest(csv)));
});
test("grant draft preserves aim, requirement IDs, citations, and missing inputs", async () => {
  const aim = "Study peer mentoring and student engagement.";
  const result = await draftGrant({ documents, aim, funding });
  assert.equal(result.sections.proposedAim, aim);
  assert.deepEqual(result.requirementMatrix.map(r => r.id), ["R1", "R2", "R3"]);
  assert.equal(result.requirementMatrix[2].status, "needs_researcher_input");
  assert.ok(result.sections.draftRationale.every(s => s.evidenceIds.length > 0));
  assert.ok(result.missingInputs.includes("Budget and budget justification"));
});
test("grant drafts abstain when research support is absent", async () => {
  const result = await draftGrant({ documents, funding, aim: "Investigate quasar magnetohydrodynamics in astrophysical plasmas." });
  assert.deepEqual(result.sections.draftRationale, []);
  assert.equal(result.research.status, "insufficient_evidence");
});
test("duplicate funding requirement IDs are rejected", async () => {
  await assert.rejects(draftGrant({ documents, aim: "Study mentoring engagement.", funding: {
    title: "Fictional fund", requirements: [{ id: "R", text: "First requirement" }, { id: "R", text: "Second requirement" }],
  } }));
});
