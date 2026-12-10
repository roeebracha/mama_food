import { fileURLToPath } from "node:url";

import { buildVercelOutput } from "./vercel-output";

// Run by Vercel's build command (vercel.json). Paths are from the repository
// root, which is the Vercel project's root.
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));

const functionDir = await buildVercelOutput({
  entry: `${repoRoot}api/index.ts`,
  outputDir: `${repoRoot}.vercel/output`,
});

console.log(`Built the API function in ${functionDir}`);
