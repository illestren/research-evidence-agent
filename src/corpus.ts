import { CorpusSchema, digest, InputError, type Chunk, type ResearchDocument } from "./domain.js";

export function chunksFor(documents: ResearchDocument[], size = 1200, overlap = 120): Chunk[] {
  if (!Number.isInteger(size) || !Number.isInteger(overlap) || size < 100 || overlap < 0 || overlap >= size)
    throw new InputError("Chunk overlap must be nonnegative and smaller than the chunk size");
  return CorpusSchema.parse(documents).flatMap(doc => {
    const chunks: Chunk[] = [];
    for (let start = 0; start < doc.text.length;) {
      const end = Math.min(start + size, doc.text.length);
      chunks.push({
        id: `C-${digest(`${doc.id}:${digest(doc.text)}:${start}:${end}`).slice(0, 20)}`,
        sourceId: doc.id, title: doc.title, start, end, text: doc.text.slice(start, end),
      });
      if (end === doc.text.length) break;
      start = end - overlap;
    }
    return chunks;
  });
}

const stopwords = new Set("a an the and or of to in is are was were for with on at by from does do what how this that".split(" "));
export const terms = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter(t => !stopwords.has(t) && t.length > 1);

/** Local BM25 baseline. No embedding model or vector database is implied. */
export function rankChunks(chunks: Chunk[], question: string) {
  const query = [...new Set(terms(question))];
  const tokens = chunks.map(c => terms(c.text + " " + c.title));
  const average = tokens.reduce((n, t) => n + t.length, 0) / Math.max(tokens.length, 1);
  const frequencies = new Map(query.map(q => [q, tokens.filter(t => t.includes(q)).length]));
  return chunks.map((chunk, i) => {
    let score = 0;
    for (const q of query) {
      const tf = tokens[i].filter(t => t === q).length;
      if (!tf) continue;
      const df = frequencies.get(q)!;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * tokens[i].length / Math.max(average, 1)));
    }
    return { chunk, score };
  }).sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
}

export function boundedBatches<T>(items: T[], chars: number, serialize: (item: T) => string): T[][] {
  const batches: T[][] = [];
  let batch: T[] = [], used = 0;
  for (const item of items) {
    const length = serialize(item).length;
    if (length > chars) throw new InputError("An individual item exceeds its context budget");
    if (used + length > chars && batch.length) { batches.push(batch); batch = []; used = 0; }
    batch.push(item); used += length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}
