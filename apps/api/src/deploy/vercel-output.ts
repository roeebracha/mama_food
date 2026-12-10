import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { build } from "esbuild";

// Above the 90s model abort, within the 3-minute stuck window, and at or below
// the 300s platform cap. The function can download the image, wait out the
// abort, and write the failed job before the platform kills it (ADR-020).
export const FUNCTION_MAX_DURATION_SECONDS = 180;

export const FUNCTION_RUNTIME = "nodejs22.x";

// The one function, served at /api. Every path is routed to it, and Hono
// matches the original path.
export const FUNCTION_NAME = "api";

// Bundled CommonJS dependencies still call require(), which ESM does not
// define. Source maps make stack traces point at the TypeScript files.
const BANNER = [
  'import { createRequire as __createRequire } from "node:module";',
  "const require = __createRequire(import.meta.url);",
  "process.setSourceMapsEnabled(true);",
].join("\n");

export interface VercelOutputPaths {
  /** The function's TypeScript entry, `api/index.ts`. */
  entry: string;
  /** The Build Output API directory, `.vercel/output` at the repository root. */
  outputDir: string;
}

/**
 * Writes a Build Output API v3 directory with one bundled Node function.
 * Workspace packages such as @mama/shared are TypeScript source, and Vercel
 * does not compile files it reaches through node_modules, so the function is
 * bundled here and Vercel deploys the result as is (ADR-027).
 */
export async function buildVercelOutput({ entry, outputDir }: VercelOutputPaths): Promise<string> {
  await rm(outputDir, { recursive: true, force: true });
  const functionDir = join(outputDir, "functions", `${FUNCTION_NAME}.func`);
  await mkdir(functionDir, { recursive: true });

  await build({
    entryPoints: [entry],
    outfile: join(functionDir, "index.mjs"),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    sourcemap: true,
    banner: { js: BANNER },
    logLevel: "warning",
  });

  await writeJson(join(functionDir, ".vc-config.json"), {
    runtime: FUNCTION_RUNTIME,
    handler: "index.mjs",
    launcherType: "Nodejs",
    shouldAddHelpers: false,
    supportsResponseStreaming: true,
    maxDuration: FUNCTION_MAX_DURATION_SECONDS,
  });

  await writeJson(join(outputDir, "config.json"), {
    version: 3,
    routes: [{ src: "/(.*)", dest: `/${FUNCTION_NAME}` }],
  });

  return functionDir;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}
