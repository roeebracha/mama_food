# AGENTS.md

Conventions for humans and coding agents working in this repository. Decisions and their rationale live in [docs/ADR.md](docs/ADR.md). This file is how to work, not why we chose the stack.

## Product

מאמא is a Hebrew-first recipe app for Israeli home cooks (about 30–65). It turns scattered recipes — handwritten notes, screenshots, and later links — into one consistent recipe the cook can edit and cook from.

The interface is Hebrew and right-to-left. Do not ship an LTR screen, an English empty state, or a control that assumes left is “back”.

## Repository map

```
apps/mobile        Expo client (React Native).
apps/api           HTTP API on Vercel. User JWT in, RLS on the query. Service role only deletes the auth user.
packages/shared    Domain contract: zod schemas, types, Hebrew fixtures.
supabase/          Local Supabase config, SQL migrations, and pgTAP tests.
```

Do not run `supabase db push`, `supabase link`, or any command that targets the hosted project. Migrations are applied only after Roee merges them. CI runs `supabase test db` against a local stack only.

`packages/shared` is consumed as TypeScript source (`workspace:*`). Do not add a build step for it unless Metro can no longer transpile it.

## Pull requests

- One topic per pull request. A reviewer should be able to name the topic in one line.
- Stack them. PR1 targets `main`. Each next PR is branched from the previous PR’s branch and targets that branch. Do not retarget a stacked PR at `main` while the parent is still open.
- Never merge. Roee (the owner and CTO) merges.
- The PR description follows `.github/pull_request_template.md`:
  1. A short English summary.
  2. A section titled `הסבר מעמיק`: a thorough Hebrew explanation of what changed, why, which alternatives were considered, and the tradeoff. Write it for a CTO who is getting sharper at system design. Include a mermaid diagram when a flow, a boundary, or a package layout is easier to see than to read.
  3. A test plan.
- CI on every PR runs `pnpm lint`, `pnpm typecheck`, and `pnpm test`. Do not weaken CI to make a PR green. Fix the code or the test.

## Secrets

- Secrets live in environment variables only.
- Commit `.env.example` with empty values. Never commit `.env` or a real key, URL of a live project, or connection string.
- `EXPO_PUBLIC_*` is compiled into the mobile binary. Allowed there: the Supabase URL, the anon key, the API base URL, the Google client IDs, and `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED` (`true` or empty). Those are public identifiers. They are still not committed with a real value.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` are the same project values, read by `apps/api`. The API does not read `EXPO_PUBLIC_*`.
- `SUPABASE_SERVICE_ROLE_KEY` and `AI_GATEWAY_API_KEY` are read by `apps/api` only. Do not import them from `apps/mobile`.

## Client boundary

- The mobile app never calls a model provider, an AI SDK, or AI Gateway. Extraction is an async job. The app sends a job and reads status. See ADR-006 and ADR-016.
- The extraction model id is `EXTRACTION_MODEL`. Do not hard-code a model in the request path. The eval script defaults are only for `pnpm --filter @mama/api eval`, and the photos stay out of git. Eval loads `apps/api/.env.local`. The AI Gateway key stays in that file (ADR-016). Local jobs finish through `retainBackgroundWork`, because `waitUntil` does not hold the promise off Vercel.
- An extraction job reads one photo or one page, never both (ADR-026). A `link` job carries `sourceUrl` and no `imageRefs`; any other job is the reverse. `sourceUrlSchema` in `packages/shared` checks a URL's shape; whether the server may fetch it is `page-address.ts`, which refuses a non-web port, a local name, and any host that resolves to a private address, on every redirect hop. Do not fetch a cook's URL with plain `fetch`; go through `fetchRecipePage`. A page's own `schema.org/Recipe` JSON-LD is read without a model when it is in Hebrew; otherwise the page text goes to `EXTRACTION_MODEL`. `EXTRACTION_PAGE_TIMEOUT_MS`, `EXTRACTION_PAGE_MAX_BYTES` and `EXTRACTION_PAGE_MAX_CHARS` cap that fetch.
- A `processing` extraction job that is at least 3 minutes old is failed the next time it is read. The model call aborts sooner: `EXTRACTION_MODEL_TIMEOUT_MS` (default 90000, must stay below that 3 minutes). Gateway and model errors, including that timeout, are logged and stored as one Hebrew sentence. `EXTRACTION_RATE_LIMIT` (default 10) and `EXTRACTION_RATE_WINDOW_SECONDS` (default 3600) cap jobs per user (ADR-020).
- The search agent (`POST /v1/search`) runs on `SEARCH_AGENT_MODEL` through AI Gateway. Its tools only read. Cards in the response come from tool results, never from the model's text (ADR-024). Since MAM-4 it has four tools: `findSavedRecipes` (by ingredients), `findSavedRecipesByName`, `getSavedRecipe` (one saved recipe by id) and `searchWebRecipes`. The two name/read tools return a saved card with empty `matchedIngredients` and `missingIngredients`; the app reads that as `not an ingredient match` and shows `מהמתכונים ששמרתם`, so do not fill those lists for such a card. The body is `{ query, history }`: `history` holds the earlier turns, oldest first, each `{ role: "cook" | "mama", text }`, at most 6 turns, 500 characters a turn and 2,000 in total. It defaults to `[]`, and over a limit is a 400, so the phone trims before it sends (`chatHistory`). The server keeps no history.
- Supabase is Postgres + Auth + Storage only. No Edge Functions. Business logic belongs in `apps/api`. See ADR-004.
- Ordinary API reads and writes use the user's JWT so RLS runs. The service role deletes the auth user and writes `extraction_jobs`. It does not read or write recipes (ADR-014, ADR-019).
- A recipe save calls `public.save_recipe` once. Do not write the child tables as separate requests (ADR-017). A category delete that hits foreign key `23503` is "in use".
- The Vercel project's Root Directory is `apps/api`, and `apps/api/vercel.json` sets `"framework": null`. `api/index.ts` at the repository root is the function's entry and it delegates to `apps/api`. Vercel does not build it: the build command `pnpm build:vercel` bundles it with esbuild into `apps/api/.vercel/output`, and that is what deploys (ADR-027). Function settings (`maxDuration`, runtime, routes) live in `apps/api/src/deploy/vercel-output.ts`, not in `vercel.json` or the Vercel dashboard. Do not switch the preset back to Hono: it builds `apps/api/src` itself and ignores the bundle.
- Hosting settings are Terraform in `infra/vercel` (ADR-028). Do not change the Vercel project in its dashboard or with `vercel env add`; change the Terraform and let Roee run `apply`. An agent may run `terraform fmt`, `validate` and `plan`, never `apply`. Variables created by the Supabase integration stay with the integration.
- Persist storage paths, not full image URLs. The bucket `recipe-images` is private, JPEG only, at most 5 MiB. Paths are `users/{uid}/...` (ADR-015, ADR-019).
- Sign-in providers are Google, and Sign in with Apple on iOS when `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED` is `true` (ADR-012, ADR-022). The Apple button stays hidden until that flag is set, including on Android. Do not hard-code a provider outside its adapter.
- Google sign-in always sends a nonce. The hashed nonce is the OAuth `nonce` parameter on the authorization-code request. The native Google Sign-In module does not forward a nonce, so do not use it for this. Hash the raw nonce with SHA-256 hex. If the ID token's nonce claim is not that hash, fail the sign-in. Do not skip nonce checks in Supabase unless a new ADR says so.
- The dev sign-in button is gated by `isDevLoginEnabled` (ADR-018). It stays off in production and when the Supabase URL is not local. A private LAN address counts as local in a dev build, which is how `pnpm dev:phone` signs in. Do not point it at the hosted project. `pnpm dev` keeps Expo in the foreground. Phone mode sets the Expo URLs for that run and does not edit `.env.local`.
- A profile row is created by the auth trigger (`id` = `auth.users.id`). An authenticated user may update only `display_name` (ADR-013). Starter categories are inserted by `apps/api` at signup, not by SQL.
- Deleting a category that still has recipes is rejected by the foreign key (`ON DELETE NO ACTION` on `recipe_categories.category_id`). Account deletion clears that user's `recipe_categories` in `clear_recipe_categories_before_profile_delete` before the category cascade (ADR-013).
- User profiles also store the provider and its subject id, copied from `auth.identities`, never from `user_metadata`.

## UI

- RTL is mandatory. Force it (`I18nManager`) and set `dir="rtl"` and `lang="he"` on web. Do not switch to LTR because the device language is English.
- Use the react-native-reusables components in `apps/mobile/components/ui` and NativeWind theme tokens. Do not add a second component library.
- Colors, type sizes and radii are tokens (ADR-023): `lib/design-tokens.ts`, mirrored in `global.css` and `tailwind.config.js`. No hex values in screens. Playpen (`font-display*`) is for headlines of 24px and up; everything a cook must read precisely is IBM Plex Sans Hebrew.
- Mama is drawn once, by `MamaStage` (ADR-025). Where she is the protagonist of a state, render `<MamaSlot pose size />` and she flies there; do not render `<Mama>` in a screen. A screen declares `useMamaScene({ placement: "hidden" })` for a photo or a focused form; otherwise she sits in the dock. Scrolling screens under the dock add `MAMA_DOCK_CLEARANCE`; a bottom bar under her passes its height as `lift`. To make her react, send a product event with `useMamaReact()`; the director in `lib/mama-director.ts` picks the pose. The chat bubble by the dock and the mamaAI tab share one thread (`useMamaChat`); do not keep a second chat state in a screen.
- Touch targets stay large enough for a thumb. Default body text stays at least the size set on the shared `Text` component. The audience is 30–65, reading Hebrew on a phone, often in a kitchen.

## Code

- TypeScript strict mode. Shared data crosses the wire as zod schemas; infer types from the schema instead of maintaining a parallel interface.
- Hebrew copy is for the product. Identifiers, comments, ADRs, and commit messages are English.
- Do not add dependencies “for later”. Each dependency should be imported by the change that introduces it.

## Checks

From the repository root:

```sh
pnpm lint
pnpm typecheck
pnpm test
```

Packages add their own `typecheck` and `test` scripts. The root runs them with `pnpm -r --if-present`.
