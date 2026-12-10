# infra/vercel

Terraform for the Vercel project `api` (ADR-028). The dashboard is read-only:
a setting that is not in this folder or in `apps/api/vercel.json` does not
exist.

## What is here

| File | What it owns |
| --- | --- |
| `project.tf` | Root Directory, framework preset (none), Node version, the Git connection |
| `environment.tf` | Variables this repository owns: `EXTRACTION_MODEL`, `SEARCH_AGENT_MODEL` |

The Supabase integration owns `SUPABASE_*`, `POSTGRES_*` and
`NEXT_PUBLIC_SUPABASE_*`. They are not managed here.

## Running it

Roee runs `apply`. An agent may run `fmt`, `validate` and `plan`, never `apply`.

```sh
export VERCEL_API_TOKEN=...   # a token scoped to roee-bracha-s-projects, never committed
cd infra/vercel
terraform init
terraform plan
terraform apply
```

State is the local `terraform.tfstate` in this folder. It is gitignored. Keep
a copy somewhere safe; if it is lost, `terraform plan` with the `import` blocks
adopts the existing project again.

## First apply (once)

1. `SEARCH_AGENT_MODEL` already exists in production as a sensitive variable,
   which nobody can read or import by key. Remove it first, so Terraform can
   create it in the open:

   ```sh
   npx vercel env rm SEARCH_AGENT_MODEL production --project api --scope roee-bracha-s-projects
   ```

   The running deployment keeps its value until the next deploy.

2. `terraform plan` should show exactly:
   - `vercel_project.api` imported, with `framework` going from `hono` to
     null and `build_command` cleared if the dashboard had one. Nothing on
     `root_directory`, `git_repository` or `node_version`.
   - two `vercel_project_environment_variable.production` to create.

   Anything else, stop and look before applying.

3. `terraform apply`, then redeploy production (or push to `main`) so the new
   variables reach the function.
