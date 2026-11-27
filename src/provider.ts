import OpenAI from "openai";
import { GroundingError, ModelClaimsSchema, type Synthesizer } from "./domain.js";
import { SYNTHESIS_SYSTEM } from "./review.js";

/** No network calls occur until model mode is explicitly requested. */
export function configuredSynthesizer(): Synthesizer {
  if (!process.env.OPENAI_API_KEY)
    throw new GroundingError("Set OPENAI_API_KEY before requesting model mode");
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.OPENAI_BASE_URL || undefined,
    timeout: 30_000, maxRetries: 0,
  });
  return async prompt => {
    try {
      const response = await client.chat.completions.create({
        model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
        messages: [{ role: "system", content: SYNTHESIS_SYSTEM }, { role: "user", content: prompt }],
        response_format: { type: "json_object" }, max_completion_tokens: 1800,
      });
      const text = response.choices[0]?.message.content;
      if (!text) throw new Error("Empty provider response");
      return ModelClaimsSchema.parse(JSON.parse(text));
    } catch {
      // Never put provider errors, raw prompts, or credentials in API error responses.
      throw new GroundingError("Model synthesis failed or returned invalid structured output; no fallback was substituted");
    }
  };
}
