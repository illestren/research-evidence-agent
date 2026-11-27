import express from "express";
import { ZodError } from "zod";
import { DatasetSchema, GroundingError, InputError, ReviewSchema, type Synthesizer } from "./domain.js";
import { review } from "./review.js";
import { analyzeDataset } from "./statistics.js";
import { draftGrant, GrantSchema } from "./grant.js";
import { configuredSynthesizer } from "./provider.js";

export function createApp(providerFactory: () => Synthesizer = configuredSynthesizer) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));
  let modelAttempts = 0;
  const provider = (mode: string) => {
    if (mode !== "model") return undefined;
    if (modelAttempts >= 20) throw new GroundingError("Process model-call cap reached; restart deliberately to reset it");
    modelAttempts++;
    return providerFactory();
  };
  app.get("/health", (_req, res) => res.json({ status: "ok", storage: "request-local", authentication: "none-local-demo-only" }));
  app.post("/review", async (req, res) => {
    const input = ReviewSchema.parse(req.body);
    res.json(await review(input, provider(input.mode)));
  });
  app.post("/analyze", (req, res) => res.json(analyzeDataset(DatasetSchema.parse(req.body))));
  app.post("/grant", async (req, res) => {
    const input = GrantSchema.parse(req.body);
    res.json(await draftGrant(input, provider(input.mode)));
  });
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ZodError) return res.status(400).json({ error: "Invalid request", issues: error.issues.map(i => ({ path: i.path, message: i.message })) });
    if (error instanceof InputError) return res.status(400).json({ error: error.message });
    if (error instanceof GroundingError) return res.status(502).json({ error: error.message });
    if (error instanceof SyntaxError) return res.status(400).json({ error: "Invalid JSON" });
    if (error && typeof error === "object" && "status" in error && error.status === 413)
      return res.status(413).json({ error: "Request exceeds the two-megabyte body limit" });
    return res.status(500).json({ error: "Request failed; raw documents and provider errors are not logged" });
  });
  return app;
}
