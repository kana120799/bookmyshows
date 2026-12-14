import "dotenv/config";
import {
  evaluateHybridFusionCases,
  evaluateLiveAgentSuite,
  evaluateSeatAdvisorCases,
} from "../lib/ai/eval";

async function main() {
  const results = [
    evaluateSeatAdvisorCases(),
    evaluateHybridFusionCases(),
  ];

  if (process.env.GOOGLE_AI_KEY) {
    results.push(await evaluateLiveAgentSuite());
  } else {
    console.warn("GOOGLE_AI_KEY not set; skipping live Gemini eval suite.");
  }

  console.log(JSON.stringify(results, null, 2));

  const hasFailures = results.some((r) => r.passed < r.total);
  if (hasFailures) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Evaluation failed:", error);
  process.exit(1);
});
