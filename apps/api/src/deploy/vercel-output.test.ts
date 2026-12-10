import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildVercelOutput, FUNCTION_MAX_DURATION_SECONDS } from "./vercel-output";

const run = promisify(execFile);
const entry = fileURLToPath(new URL("../../../../api/index.ts", import.meta.url));

// Loads the bundle in a plain Node process, the way Vercel's launcher does,
// and calls the default export as a Node (req, res) handler. Nothing from the
// workspace is resolvable from the temp directory, so a module that was left
// out of the bundle fails here the way MAM-1 failed in production.
const SERVE_ONE_REQUEST = `
import { createServer } from "node:http";
const { default: handler } = await import(process.argv[1]);
const server = createServer(handler).listen(0, async () => {
  const { port } = server.address();
  const response = await fetch(\`http://127.0.0.1:\${port}/v1/categories\`);
  console.log(JSON.stringify({ status: response.status, body: await response.json() }));
  server.close();
});
`;

describe("buildVercelOutput", () => {
  let outputDir: string;
  let functionDir: string;

  beforeAll(async () => {
    outputDir = await mkdtemp(join(tmpdir(), "mama-vercel-output-"));
    functionDir = await buildVercelOutput({ entry, outputDir });
  }, 60_000);

  afterAll(async () => {
    await rm(outputDir, { recursive: true, force: true });
  });

  it("routes every path to one Node function with the extraction time limit", async () => {
    const config = JSON.parse(await readFile(join(outputDir, "config.json"), "utf8"));
    expect(config).toEqual({ version: 3, routes: [{ src: "/(.*)", dest: "/api" }] });

    const vcConfig = JSON.parse(await readFile(join(functionDir, ".vc-config.json"), "utf8"));
    expect(vcConfig).toMatchObject({
      handler: "index.mjs",
      launcherType: "Nodejs",
      maxDuration: FUNCTION_MAX_DURATION_SECONDS,
    });
    // Above the 90s model abort, within the 3-minute stuck window (ADR-020).
    expect(FUNCTION_MAX_DURATION_SECONDS).toBeGreaterThan(90);
    expect(FUNCTION_MAX_DURATION_SECONDS).toBeLessThanOrEqual(180);
  });

  it("serves the API from the bundle alone, with no workspace package to resolve", async () => {
    const { stdout } = await run(
      process.execPath,
      ["--input-type=module", "-e", SERVE_ONE_REQUEST, join(functionDir, "index.mjs")],
      { cwd: outputDir, env: { PATH: process.env.PATH ?? "" }, timeout: 30_000 },
    );
    expect(JSON.parse(stdout.trim())).toEqual({ status: 401, body: { error: "unauthorized" } });
  }, 60_000);
});
