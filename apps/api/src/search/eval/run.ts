/**
 * real-api: the live tier of the search eval. Every case makes real model
 * calls through AI Gateway, and web cases make real web searches, on Roee's
 * account. Do not run it without Roee's approval. It is not part of CI, and
 * there is no nightly job.
 *
 *   pnpm --filter @mama/api eval:search --models google/gemini-3.5-flash,openai/gpt-5-mini
 *
 * Each model answers every golden question over the fixed library, in an
 * in-memory store. The run fails (exit code 1) on any hard gate. Soft targets
 * are printed for tuning.
 */
import type { Caller } from "../../store";
import { createMemoryStore } from "../../memory-store";
import { runSearchAgent } from "../agent";
import { evalModelList } from "../../eval/models";
import { GOLDEN_CASES, GOLDEN_LIBRARY } from "./golden";
import { scoreCase, summarize, type CaseRun } from "./score";

const evalCook: Caller = { userId: "eval-cook", jwt: "eval" };

export function modelsFromArgs(argv: readonly string[]): string | undefined {
  const index = argv.indexOf("--models");
  if (index !== -1) {
    return argv[index + 1];
  }
  return argv.find((arg) => arg.startsWith("--models="))?.slice("--models=".length);
}

async function main() {
  const requested = modelsFromArgs(process.argv.slice(2)) ?? process.env.SEARCH_EVAL_MODELS;
  if (!requested?.trim()) {
    // No silent default here: every model listed is billed per case.
    console.log("Name the models: eval:search --models <gateway id>[,<gateway id>]. This makes real-api calls.");
    process.exitCode = 1;
    return;
  }
  const models = evalModelList(requested);
  const store = createMemoryStore();
  for (const recipe of GOLDEN_LIBRARY) {
    await store.saveRecipe(evalCook, recipe);
  }
  let failed = false;
  for (const modelId of models) {
    const scores = [];
    for (const goldenCase of GOLDEN_CASES) {
      const run: CaseRun = { result: null, tools: [], finishReason: null };
      try {
        run.result = await runSearchAgent(
          store,
          evalCook,
          { query: goldenCase.query, history: goldenCase.history ?? [] },
          {
            modelId,
            log: () => {},
            onRun: (info) => {
              run.tools = info.tools;
              run.finishReason = info.finishReason;
            },
          },
        );
      } catch (error) {
        run.error = error instanceof Error ? error.name : "error";
      }
      scores.push(scoreCase(goldenCase, run));
    }
    const summary = summarize(scores);
    failed ||= !summary.pass;
    console.log(
      JSON.stringify(
        {
          modelId,
          pass: summary.pass,
          toolChoice: summary.toolChoice,
          cardRecall: summary.cardRecall,
          followUps: summary.followUps,
          belowTarget: summary.belowTarget,
          hardFailures: summary.hardFailures,
        },
        null,
        2,
      ),
    );
  }
  process.exitCode = failed ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
