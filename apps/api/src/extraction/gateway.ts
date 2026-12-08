import { createGateway, generateText, Output } from "ai";

import type { ExtractableSourceType } from "@mama/shared";

import { modelRecipeSchema } from "./draft";
import { extractionModelTimeoutMs } from "./limits";
import type { ModelCall } from "./worker";

function prompt(sourceType: string): string {
  return [
    "Extract one recipe from this image.",
    "The image is a handwritten note, a screenshot, or a photo of a recipe.",
    `The source type is ${sourceType}.`,
    "Write the title, ingredient names, notes, and steps in Hebrew.",
    "List every ingredient the recipe uses, including one that appears only in a step.",
    "Use null when a number or a note is not in the image.",
    "Do not invent ingredients that are not visible.",
    "Steps are the cooking actions, in order, one string each.",
  ].join(" ");
}

export async function extractWithUsage(input: {
  modelId: string;
  bytes: Uint8Array;
  sourceType: ExtractableSourceType;
  mediaType?: string;
  abortSignal?: AbortSignal;
}): Promise<{ output: unknown; inputTokens?: number; outputTokens?: number }> {
  const gateway = createGateway({
    ...(process.env.AI_GATEWAY_API_KEY ? { apiKey: process.env.AI_GATEWAY_API_KEY } : {}),
    ...(process.env.AI_GATEWAY_BASE_URL ? { baseURL: process.env.AI_GATEWAY_BASE_URL } : {}),
  });
  const result = await generateText({
    model: gateway(input.modelId),
    abortSignal: input.abortSignal ?? AbortSignal.timeout(extractionModelTimeoutMs()),
    output: Output.object({ schema: modelRecipeSchema }),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt(input.sourceType) },
          { type: "file", mediaType: input.mediaType ?? "image/jpeg", data: input.bytes },
        ],
      },
    ],
  });
  return {
    output: result.output,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
  };
}

export const callGatewayModel: ModelCall = async (input) => (await extractWithUsage(input)).output;
