import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { draftFromModel } from "../extraction/draft";
import { extractWithUsage } from "../extraction/gateway";
import { extractionModelTimeoutMs } from "../extraction/limits";
import { modelIdForOneShot } from "./models";
import { mediaTypeForPhoto, photoPathFromArgv, redactSecrets } from "./photo-file";

const USAGE = "Usage: pnpm --filter @mama/api extract:one -- <photo>";

export async function extractOnePhoto(photoPath: string): Promise<void> {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key?.trim()) {
    console.error("AI_GATEWAY_API_KEY is empty. Paste it in apps/api/.env.local and run this again.");
    process.exitCode = 1;
    return;
  }
  const modelId = modelIdForOneShot(process.env);
  const absolute = path.resolve(photoPath);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(absolute));
  } catch {
    console.error(`Could not read ${absolute}`);
    process.exitCode = 1;
    return;
  }
  try {
    const result = await extractWithUsage({
      modelId,
      bytes,
      sourceType: "photo",
      mediaType: mediaTypeForPhoto(absolute),
      abortSignal: AbortSignal.timeout(extractionModelTimeoutMs()),
    });
    const draft = draftFromModel(result.output, "photo", [
      { id: "extract-one", path: `users/local/${path.basename(absolute)}` },
    ]);
    console.log(
      JSON.stringify(
        {
          modelId,
          inputTokens: result.inputTokens ?? null,
          outputTokens: result.outputTokens ?? null,
          draft,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    console.error(redactSecrets(message, key));
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const photo = photoPathFromArgv(process.argv);
  if (!photo) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  await extractOnePhoto(photo);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
