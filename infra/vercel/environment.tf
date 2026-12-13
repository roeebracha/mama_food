# Environment variables this repository owns. They are model ids, not secrets,
# so they are written here in the open and reviewed like code.
#
# Not managed here: SUPABASE_*, POSTGRES_* and NEXT_PUBLIC_SUPABASE_*. The
# Supabase integration in Vercel created them and rotates them. Managing them
# here as well would give one value two owners (ADR-028).
#
# AI_GATEWAY_API_KEY is not set on Vercel. The gateway code passes a key only
# when the variable exists; without one, the AI SDK on a Vercel deployment is
# expected to use the deployment's OIDC token. The first production extraction
# after apply confirms it; if it fails with an auth error, the key comes back
# as a sensitive variable (ADR-028).
#
# Both model ids target production only. Preview deployments do not get them.
# The optional tuning variables (EXTRACTION_MODEL_TIMEOUT_MS, EXTRACTION_RATE_*,
# EXTRACTION_PAGE_*) are not set here; the code defaults apply. See README.md.

locals {
  production_variables = {
    # ADR-016: the model chosen by the extraction eval.
    EXTRACTION_MODEL = "google/gemini-3.5-flash"
    # ADR-024: the mamaAI search agent.
    SEARCH_AGENT_MODEL = "google/gemini-3.5-flash"
  }
}

resource "vercel_project_environment_variable" "production" {
  for_each = local.production_variables

  project_id = vercel_project.api.id
  key        = each.key
  value      = each.value
  target     = ["production"]
  sensitive  = false
}
