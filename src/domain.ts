import { createHash } from "node:crypto";
import { z } from "zod";

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const DocumentSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  title: z.string().trim().min(1).max(200),
  year: z.number().int().min(1800).max(2100),
  studyType: z.enum(["trial", "observational", "review", "other"]),
  text: z.string().min(20).max(120_000).refine(text => text.trim().length >= 20, "Document must contain substantive text"),
}).strict();
export const CorpusSchema = z.array(DocumentSchema).min(1).max(50).superRefine((docs, ctx) => {
  if (new Set(docs.map(d => d.id)).size !== docs.length)
    ctx.addIssue({ code: "custom", message: "Document IDs must be unique" });
  if (docs.reduce((n, d) => n + d.text.length, 0) > 1_000_000)
    ctx.addIssue({ code: "custom", message: "Corpus exceeds one million characters" });
});
export const DatasetSchema = z.object({
  csv: z.string().min(1).max(500_000),
  column: z.string().min(1).max(100),
  groupBy: z.string().min(1).max(100).optional(),
}).strict();
export const ReviewSchema = z.object({
  question: z.string().trim().min(3).max(500),
  documents: CorpusSchema,
  minYear: z.number().int().min(1800).max(2100).optional(),
  studyType: DocumentSchema.shape.studyType.optional(),
  contextChars: z.number().int().min(4000).max(24_000).default(8000),
  mode: z.enum(["extractive", "model"]).default("extractive"),
  dataset: DatasetSchema.optional(),
}).strict();
export type ResearchDocument = z.infer<typeof DocumentSchema>;
export type ReviewInput = z.input<typeof ReviewSchema>;
export type Chunk = { id: string; sourceId: string; title: string; start: number; end: number; text: string };
export type Evidence = {
  id: string;
  kind: "document" | "dataset";
  sourceId: string;
  title: string;
  quote: string;
  score: number;
  locator: {
    chunkId?: string; start?: number; end?: number;
    datasetHash?: string; records?: number[]; column?: string;
  };
};
export const ModelClaimsSchema = z.object({
  claims: z.array(z.object({
    statement: z.string().trim().min(1).max(800),
    evidenceIds: z.array(z.string().min(1).max(100)).min(1).max(8),
  }).strict()).min(1).max(8),
  limitations: z.array(z.string().min(1).max(500)).max(8),
}).strict();
export type ModelClaims = z.infer<typeof ModelClaimsSchema>;
export type Synthesizer = (prompt: string) => Promise<ModelClaims>;

export class InputError extends Error {}
export class GroundingError extends Error {}
