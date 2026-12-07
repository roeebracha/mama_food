import { createGateway, generateText, Output } from "ai";

import type { ExtractableSourceType } from "@mama/shared";

import { modelRecipeSchema } from "./draft";
import { extractionModelTimeoutMs } from "./limits";
import { extractionPrompt } from "./prompt";
import type { ModelCall } from "./worker";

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
          { type: "text", text: extractionPrompt(input.sourceType) },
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
