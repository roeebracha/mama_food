# The Vercel project that serves apps/api. Every setting that decides how the
# API is built and deployed lives here or in apps/api/vercel.json, not in the
# dashboard (ADR-027, ADR-028).

import {
  to = vercel_project.api
  id = "prj_utQWUKt1qnkvTlYBZ5duZR1zYaqL"
}

resource "vercel_project" "api" {
  name = "api"

  # Vercel looks for apps/api/vercel.json and apps/api/.vercel/output here.
  root_directory = "apps/api"

  # No preset. With Hono, Vercel compiles apps/api itself and ignores the
  # bundle. apps/api/vercel.json also says "framework": null and owns the build
  # command, because both change with the code (ADR-027).
  framework = null

  # The build step. The function's own runtime is set in
  # apps/api/src/deploy/vercel-output.ts.
  node_version = "26.x"

  # Pushes to main deploy production; other branches deploy previews.
  git_repository = {
    type              = "github"
    repo              = "roeebracha/mama_food"
    production_branch = "main"
  }
}
