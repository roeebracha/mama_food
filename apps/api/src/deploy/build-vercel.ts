import { fileURLToPath } from "node:url";

import { buildVercelOutput } from "./vercel-output";

// Run by Vercel's build command (apps/api/vercel.json). The Vercel project's
// Root Directory is apps/api, and Vercel only picks up a Build Output API
// directory at <Root Directory>/.vercel/output. Anywhere else it is ignored
// and the framework preset builds the app itself (ADR-027).
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

const functionDir = await buildVercelOutput({
  entry: `${repoRoot}api/index.ts`,
  outputDir: `${projectRoot}.vercel/output`,
});

console.log(`Built the API function in ${functionDir}`);
