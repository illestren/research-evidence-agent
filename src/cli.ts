import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { review } from "./review.js";
import { draftGrant } from "./grant.js";
import { analyzeDataset } from "./statistics.js";
import { configuredSynthesizer } from "./provider.js";

const json = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const sample = (name: string) => fileURLToPath(new URL(`../examples/${name}`, import.meta.url));
async function main() {
  const args = process.argv.slice(2);
  const model = args.includes("--ai");
  const positional = args.filter(arg => arg !== "--ai");
  const [command, file, question, group] = positional;
  const mode = model ? "model" as const : "extractive" as const;
  const provider = model ? configuredSynthesizer() : undefined;
  let output: unknown;
  if (command === "demo") {
    const documents = await json(sample("corpus.json"));
    const dataset = { csv: await readFile(sample("observations.csv"), "utf8"), column: "engagement_score", groupBy: "group" };
    output = {
      disclosure: "All papers, observations, and funding requirements are fictional demonstration fixtures.",
      literatureReview: await review({ question: "What evidence links peer mentoring and student engagement?", documents, dataset, mode }, provider),
      grantDraft: await draftGrant({
        aim: "Study peer mentoring and student engagement while examining measurement limitations.",
        funding: await json(sample("funding.json")), documents, dataset, mode,
      }, provider),
    };
  } else if (command === "review" && file && question && positional.length === 3) {
    output = await review({ documents: await json(file), question, mode }, provider);
  } else if (command === "analyze" && file && question && positional.length <= 4 && !model) {
    output = analyzeDataset({ csv: await readFile(file, "utf8"), column: question, groupBy: group });
  } else if (command === "grant" && file && question && group && positional.length === 4) {
    output = await draftGrant({ documents: await json(file), funding: await json(question), aim: group, mode }, provider);
  } else throw new Error([
    "Usage:",
    "  pnpm demo",
    '  pnpm cli review examples/corpus.json "peer mentoring engagement" [--ai]',
    "  pnpm cli analyze examples/observations.csv engagement_score group",
    '  pnpm cli grant examples/corpus.json examples/funding.json "Study peer mentoring engagement" [--ai]',
  ].join("\n"));
  console.log(JSON.stringify(output, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Command failed"); process.exitCode = 1; });
