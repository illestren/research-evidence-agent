import { z } from "zod";
import { ReviewSchema, type Synthesizer } from "./domain.js";
import { terms } from "./corpus.js";
import { review } from "./review.js";

export const GrantSchema = z.object({
  aim: z.string().trim().min(10).max(500),
  funding: z.object({
    title: z.string().min(1).max(200),
    requirements: z.array(z.object({
      id: z.string().regex(/^[A-Za-z0-9_-]{1,50}$/),
      text: z.string().min(5).max(500),
    }).strict()).min(1).max(15).refine(items => new Set(items.map(i => i.id)).size === items.length,
      "Requirement IDs must be unique"),
  }).strict(),
  documents: ReviewSchema.shape.documents,
  dataset: ReviewSchema.shape.dataset,
  mode: ReviewSchema.shape.mode,
}).strict();

export async function draftGrant(raw: z.input<typeof GrantSchema>, synthesize?: Synthesizer) {
  const input = GrantSchema.parse(raw);
  const result = await review({ documents: input.documents, question: input.aim, dataset: input.dataset, mode: input.mode }, synthesize);
  return {
    status: "draft_requires_researcher_review",
    opportunity: input.funding.title,
    sections: {
      proposedAim: input.aim,
      draftRationale: result.claims.map(c => ({ text: `Supplied evidence reports: ${c.statement}`, evidenceIds: c.evidenceIds })),
      proposedApproach: "Researcher to specify the design, recruitment, sample-size justification, analysis plan, and feasibility evidence.",
      dataNote: result.analysis ? "Attached CSV statistics describe supplied observations only; they do not establish feasibility or causal effects." : "No structured dataset was supplied.",
    },
    requirementMatrix: input.funding.requirements.map(requirement => {
      const words = new Set(terms(requirement.text));
      const evidenceIds = result.evidence.filter(e => terms(e.quote).some(t => words.has(t))).map(e => e.id);
      return { ...requirement, evidenceIds,
        status: evidenceIds.length ? "candidate_evidence_needs_review" : "needs_researcher_input" };
    }),
    missingInputs: ["Verified eligibility and sponsor rules", "Budget and budget justification",
      "Named investigators and verified credentials", "Timeline, institutional approvals, and ethics review where applicable"],
    research: result,
    limitations: ["Requirement matching is lexical triage, not a determination that a funding requirement has been met.",
      "No grant is submitted. No awards, personnel, credentials, budgets, or eligibility are invented."],
  };
}
