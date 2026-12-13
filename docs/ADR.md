# מאמא — Architecture Decision Records

This is the single record of decisions so far. When a decision changes, edit it here and say what changed at the bottom of that record. Do not open a second ADR file until this one is hard to navigate.

The Hebrew deep-dive for the pull request that introduced a record lives in that PR, under `הסבר מעמיק`. This file stays in English so a diff of a decision is reviewable line by line.

## How to read a record

Each record has the context, the decision, why this option won, what else was considered, and the consequences that later code has to respect.

---

## ADR-001 — Launch in Israel, Hebrew first

**Status:** Accepted

**Context.** The first cooks are in Israel, roughly ages 30–65. Their recipes show up as handwritten notes, screenshots, WhatsApp forwards, and short videos. The promise of the product is one consistent recipe format. An English-first UI, or a bilingual UI on day one, spends the layout budget on a second direction and a second copy deck before the Hebrew reading experience is any good.

**Decision.** The first launch is Israel only. The interface is Hebrew and right-to-left, including navigation, forms, and empty states. The app does not follow the phone’s language into English. A Hebrew-speaking cook whose phone is set to English still gets RTL.

**Also considered.**

- Shipping bilingual from day one. Every screen, error, and empty state would be written twice, and RTL bugs would hide in the language we test less.
- An English shell with Hebrew recipe bodies. The cook reads the buttons, the filters, and cook mode as much as the recipe itself.

**Consequences.** RTL is mandatory in `apps/mobile`. Product copy is Hebrew. Identifiers, this file, and the English half of a pull request stay in English.

---

## ADR-002 — Mobile first, Expo (React Native)

**Status:** Accepted

**Context.** The MVP starts from a photo of a handwritten note or a screenshot that is already on the phone. That needs the camera and the photo library. Later, the iOS share sheet is the natural way a screenshot becomes a recipe. The same person cooks from the phone with the screen kept awake.

**Decision.** The client is an Expo app on the latest stable SDK (SDK 58 as of this writing), with Expo Router, in the managed workflow. We do not commit `ios/` or `android/` until a native module forces prebuild.

**Why Expo.**

- Camera, image picker, keep-awake, fonts, and splash are SDK modules. We do not maintain Xcode and Gradle projects to get them.
- A share extension is a native target. Expo’s config plugins and prebuild are the path when we add it. A website cannot register one.
- Expo Router’s files map onto the flows we actually have: list, recipe, cook mode, and add → processing → review.

**Also considered.**

- A responsive website (for example Next.js) as the primary client. The import channels are the camera roll and, later, the share sheet. A web build of the Expo app is still how we review screenshots in CI-less environments. It is not the product surface.
- Flutter. The shared contract and the future API are TypeScript. One language from the schema to the screen is worth more than Flutter’s renderer.
- The React Native CLI, bare. It adds native-project ownership before we have a custom native module.

**Consequences.** `apps/mobile` is the only client in this MVP. `expo start --web` is a development target.

---

## ADR-003 — UI with react-native-reusables and NativeWind

**Status:** Accepted

**Context.** We need buttons, inputs, cards, and chips that work in light and dark mode and stay accessible. We do not need an original design system before the recipe loop is real.

**Decision.** Use react-native-reusables, the shadcn/ui port: components are copied into the app, behavior comes from RN Primitives. Style them with NativeWind. The stable line is NativeWind 4.2.x on Tailwind CSS 3. Theme tokens live in `global.css` and are mirrored in `lib/theme.ts` for React Navigation.

**Why this pair.**

- The components are source we own. Hebrew type size and a 44px target can diverge from the upstream default without a library release.
- The NativeWind registry is what upstream publishes for this choice. NativeWind 5 is still a release candidate; the MVP does not depend on it.
- Light and dark mode are CSS variables, so the same components work at night in the kitchen.

**Also considered.**

- Uniwind, which speaks Tailwind 4 and is the newer engine reusables also supports. The accepted UI decision names NativeWind, and the registry we vendor from is the NativeWind one. Revisit when NativeWind 5 is a stable release.
- React Native Paper, or a hand-rolled `StyleSheet` kit. Either means restyling every control, and neither gives the shadcn-shaped names (`Button`, `Card`, `Input`) the rest of the TypeScript ecosystem already uses.

**Consequences.** Primitives live in `apps/mobile/components/ui`. A second component library does not get added beside them.

---

## ADR-004 — Supabase for Postgres, Auth, and Storage

**Status:** Accepted. The CTO decided this. It is not a vendor trial and not a “planned if we get there”.

**Context.** A handwritten recipe is private. We need a relational store for recipes, categories, and extraction jobs; a user id the database can trust from Apple and Google sign-in; and a place for the original images, authorized as the same user. We also need to be able to leave the vendor later without rewriting the product.

**Decision.** Use Supabase for exactly three things: Postgres, Auth, and Storage.

### Why these three fit together

1. **Plain Postgres.** The database is Postgres. Tables, migrations, constraints, and `pg_dump` are the same tools we would use on any other Postgres host. We are not adopting a proprietary document model.

2. **Apple and Google id tokens, verified by Auth.** Supabase Auth checks the identity token from Sign in with Apple and from Google. We do not write that verification for the MVP. The session JWT is what Postgres sees as the user.

3. **Row Level Security.** RLS is a Postgres feature. A policy of the form “this row is visible when `user_id = auth.uid()`” still holds if the API forgets a `WHERE` clause, and it still holds if someone calls PostgREST with the anon key. That is the safety net. It is not the product rules engine. Product rules live in our API, described below.

4. **Storage under the same identity.** Original images sit in a private bucket. A signed URL is minted for a path the caller is allowed to read. The identity that passes RLS on a recipe row is the identity that may read that recipe’s images. Rows and blobs share one auth story.

### The boundary we will not cross

- **No Edge Functions.** Product behavior does not run in Supabase’s function runtime. A second backend would split transactions and tests.
- **No product rules in triggers.** Triggers and constraints may protect integrity (foreign keys, `NOT NULL`, uniqueness). A trigger that creates a shopping list, calls a model, or decides who may share a recipe is business logic in the wrong process.
- **The phone does not use PostgREST as its API.** The app may use the Supabase Auth SDK to exchange an Apple or Google id token for a session. Creating a recipe, starting extraction, and minting a signed URL are HTTP calls to our API.

### Business logic lives in `apps/api`

`apps/api`, later, hosted on Vercel, is the only place that:

- creates and updates recipes and categories
- starts an extraction job and calls AI Gateway
- mints signed upload and download URLs
- deletes an account, which Apple’s guideline 5.1.1(v) requires to exist inside the app

The API is ordinary TypeScript on an ordinary HTTP server. Vercel is the planned host because the deployment unit is a web service, not because the domain model depends on Vercel. The host can change. This boundary cannot: product code stays in a codebase we run tests against, not in a vendor function.

Ordinary recipe and category requests run with the signed-in user's JWT, so the `auth.uid()` policies actually execute. The service role bypasses RLS, so it is reserved for the few operations a user-scoped query cannot do. Account deletion is the obvious one: the API has to remove the auth user, the profile, the rows, and the objects, including after the session is no longer valid. A handler that opens the service role for a normal read has turned the safety net off, and review treats it that way.

### Our profile, keyed by the provider subject

`auth.users` is not our user.

Apple and Google each issue a stable subject (`sub`) for this app. We store a profile row in our own schema. Its identity is the provider plus that subject (`apple` + `sub`, or `google` + `sub`). The row may also store `auth.users.id`, because today’s RLS policies compare against `auth.uid()`. That column is an adapter. If we leave Supabase Auth, the profile’s primary key is still the provider subject, and the adapter is pointed at the new issuer.

Display name and email are attributes copied at sign-in. They are not the key. Apple may omit the email after the first consent, so a schema that keys the person by email will break.

### Store a storage path, never a full URL

An original image is stored as a path inside the bucket, for example:

```
users/{profileId}/recipes/{recipeId}/{imageId}.jpg
```

It is not stored as `https://<project>.supabase.co/storage/v1/object/sign/...`. Signed URLs expire, they embed the project host, and a migration that rewrites every row is the migration we are designing ourselves out of. The API checks that the caller owns the recipe, then turns the path into a signed URL for that response. Replacing Storage means replacing the signer and copying objects. The recipe rows stay valid.

`packages/shared` rejects absolute `http` and `https` URLs on image refs, so the rule is in the contract. A `file://` or `blob:` URI from the image picker is a client preview. It is not a persisted path. The MVP’s in-memory save writes a storage-shaped path and keeps the preview URI in memory next to it, which is the same split the API will have between the database and the upload.

### RLS stays small, and it gets tests

Policies are own-row checks: `user_id = auth.uid()` on the tables that hold a person’s recipes and categories, and a storage policy whose path prefix is that same user. They are not a rules engine for quotas, sharing, or moderation. Those are `apps/api` tests.

When the schema is written, the policies are covered by automated tests: a user reads and writes their rows, and does not read another user’s rows, including through a storage path they guessed. A policy that encodes a product rule does not get added.

### Exit

Leaving Supabase is a hosting change if we keep this boundary, and a rewrite of the auth adapter if we do not.

| Piece | Comes with us | What changes on exit |
| --- | --- | --- |
| Tables, SQL, migrations | Yes. It is Postgres. | The connection string and the roles. |
| Recipe rows and profile rows | Yes, via `pg_dump`. | The adapter column that stored `auth.users.id`. The provider subject stays the key. |
| Image bytes | Yes. Copy the bucket. | The function that maps a path to a URL. Paths inside rows do not change. |
| Sessions | No. Supabase Auth issued the JWT. | Sign-in that checks Apple and Google id tokens, and the claim we use in place of `auth.uid()`. |
| RLS policies | The SQL file comes with the schema. `auth.uid()` is Supabase’s helper over the JWT. | **This is the main rewrite.** Every policy that calls `auth.uid()` has to call the new database’s equivalent, for example a helper that reads `current_setting('request.jwt.claim.sub', true)`. The policies were kept to own-row checks so the rewrite is a handful of predicates, not application code scattered through screens. |
| Business rules | Already in `apps/api`. | Nothing in product code, as long as the API speaks SQL and storage paths. |

```mermaid
flowchart LR
  subgraph phone [apps/mobile]
    UI[Hebrew RTL client]
  end
  subgraph api [apps/api on Vercel]
    Rules[Recipes, categories, account deletion]
    Signer[Signed URL from a storage path]
    Jobs[Extraction jobs]
  end
  subgraph supa [Supabase only]
    Auth[Auth]
    DB[(Postgres + minimal RLS)]
    Bucket[Private storage bucket]
  end
  Models[AI Gateway]
  UI -->|Apple or Google id token| Auth
  UI -->|our HTTP API| Rules
  Rules --> DB
  Rules --> Signer
  Signer --> Bucket
  Jobs --> Models
  UI -.->|does not call a model| Models
  UI -.->|does not call Edge Functions| supa
```

**Also considered.**

- Firebase (Auth, Firestore, Cloud Storage). Firestore is not Postgres. Security rules are a different language from SQL, and leaving means a data-model migration rather than `pg_dump`.
- Our own auth and our own Postgres on day one. Apple and Google token checks, refresh, and private file URLs are solved. Building them now would spend the MVP on identity instead of the recipe loop. The table above is how that shortcut stays reversible.
- Edge Functions beside the tables. That is a second backend. The decision is one API we own.

**Consequences.**

- `.env.example` lists the public Supabase URL and anon key, the server-only service role key, and the server-only AI Gateway key.
- There is no Edge Function directory. A proposal to add one is a proposal to put that behavior in `apps/api` instead.
- The first schema PR includes RLS tests and stores image paths. It does not store signed URLs, and it does not key people by email.

**Update.** Extraction job writes are the other service-role case. `authenticated` cannot insert, update, or delete `extraction_jobs`, so the user JWT cannot do it either. See ADR-019. Recipe and category queries stay on the user JWT.

---

## ADR-005 — Sign in with Apple and Google only

**Status:** Superseded for the first ship by ADR-012. The text below is the original decision.

**Context.** App Store Review Guideline 4.8 requires that an app which offers a third-party login also offer an equivalent option. Sign in with Apple is that option. Guideline 5.1.1(v) requires that an app which creates an account also lets the person delete it inside the app.

**Decision.** The only sign-in methods are Sign in with Apple and Google. There is no email/password, no phone code, and no other social provider. Account deletion is an action in the app. `apps/api` performs it: profile row, recipes, storage objects, and the auth user.

**Why these two.** Google is already on most Android phones we care about. Apple is required next to a third-party login, and it is the login iOS users expect. Email and a password would add reset mail and a third account type to delete, without helping the first recipe into the app.

**Also considered.**

- An email magic link as a third method. Useful for someone who will not use either provider. Not needed to learn whether the recipe loop works.
- Staying device-local forever. The MVP client is local because the API is not built yet. The account model in ADR-004 is what the API will implement. We do not invent a second identity for the device and then migrate off it.

**Consequences.** The future login screen has two buttons. Deletion is API scope, not a switch that hides the profile locally.

---

## ADR-006 — Extraction is a server-side async job

**Status:** Accepted

**Context.** Reading a handwritten Hebrew recipe from a photo is a model call. It is slow, it costs money per image, and the prompt plus the image should not be assembled inside an app binary. Which model is good enough on real handwriting is not known yet.

**Decision.**

- The phone never calls a model provider or AI Gateway. It creates an extraction job and reads the status.
- The job runs in `apps/api`. Status is `queued`, `processing`, `done`, or `failed`. `done` carries a draft recipe for the cook to correct. `failed` carries an error string and no draft.
- The model is reached through AI Gateway, so the provider can change without an app release. The model id is chosen by an evaluation on real handwritten Hebrew photos, not by a constant in the client.
- Until `apps/api` exists, the app uses a mock that implements the same job shape. The screens are the real screens. Swapping in the HTTP client is an implementation change, not a UI rewrite.

```mermaid
sequenceDiagram
  participant Cook
  participant App as apps/mobile
  participant API as apps/api
  participant GW as AI Gateway
  Cook->>App: Camera, gallery, or screenshot
  App->>API: Create ExtractionJob
  API-->>App: queued
  API->>API: processing
  API->>GW: Image and prompt
  GW-->>API: Structured draft
  API-->>App: done, plus draft
  Cook->>App: Correct the draft and save
  App->>API: Recipe and storage paths
```

**Also considered.**

- Calling the model from the client with a key in the bundle. The key and the prompt would ship to every phone, and we could not change the model or enforce a quota without a release.
- One HTTP request that stays open until the model returns, as the client contract. A handwritten page can outlive a mobile timeout and a function timeout. The client contract is the job and its status, so the API can do the work inline at first and move it to a queue later without changing the app. The status values exist so the UI can say “מפענחים” honestly.

**Consequences.** `AGENTS.md` forbids a client-side model call. `AI_GATEWAY_API_KEY` is server-only. `packages/shared` defines `ExtractionJob`. The MVP UI talks to a mock of that shape.

---

## ADR-007 — A pnpm workspace monorepo

**Status:** Accepted

**Context.** The recipe the cook edits and the recipe the API will store have to be the same object. Publishing an npm package, or copying types between two repositories, is more process than two packages need.

**Decision.** One repository, managed by pnpm workspaces.

```
apps/mobile      Expo client. This is the MVP.
apps/api         Our API on Vercel. Documented here. Not scaffolded.
packages/shared  Zod schemas, inferred types, Hebrew fixtures.
```

An empty `apps/api` package would look like the API exists. It does not, so the directory is not created.

The root owns TypeScript, ESLint, and the GitHub Actions workflow that runs `pnpm lint`, `pnpm typecheck`, and `pnpm test`. Each package that has code adds a `typecheck` script. A package that has tests adds a `test` script. The root runs both with `pnpm -r --if-present`.

pnpm uses `nodeLinker: hoisted`. Expo has supported isolated installs since SDK 54, and a number of React Native libraries still mis-resolve when dependencies are isolated. Hoisting is the fallback the Expo monorepo guide describes for that failure, and it is what the react-native-reusables template uses. Isolated mode is worth another try once the native dependency set is boring.

`packages/shared` is imported as TypeScript source through `workspace:*`. Metro transpiles it. There is no compile-to-`dist` step to forget before the app can start.

**Why one repo.**

- The app and the future API import the same schema. A breaking change shows up in typecheck of both.
- One workflow covers the contract and the client.
- Stacked pull requests have one review queue.

**Also considered.**

- Two repositories, with the contract published to a registry or copied. The mock job and the API would drift the first week someone is in a hurry.
- Turborepo or Nx now. Two packages do not need a task graph. Add a runner when `apps/api` and its tests make the recursive scripts slow.
- npm or Yarn workspaces. pnpm is the package manager: `workspace:*` cannot silently resolve a registry package of the same name, and CI installs from a frozen lockfile.

**Consequences.** New code goes under `apps/*` or `packages/*`. A dependency is declared in the package that imports it.

---

## ADR-008 — What the MVP includes

**Status:** Accepted

**In this MVP.**

- Import from a photo: camera, photo library, or a screenshot the cook already saved
- Review and edit the extracted draft: title, ingredients, steps, category
- Categories, including a simple way to manage them
- Search
- Recipe view: title, times, ingredients, and steps at normal reading size

**Not in this MVP.**

- Cook mode. The large-type step screen was not approved. See ADR-011.

- Import from a URL
- Import from WhatsApp
- Sharing a recipe with someone else
- A shopping list
- The real Supabase project, the auth screens, and `apps/api` (decided in ADR-004, not built)
- The real model call (the eval on handwritten Hebrew photos has not picked a model)

**Why the cut is here.** The question we need answered is whether a cook will photograph a note, fix the draft, and cook from the result. A link parser, a WhatsApp parser, sharing, and a shopping list are different products sharing a noun. The recipe schema still includes `link` as a source type, so adding that import later does not require a new enum value. The UI does not offer it.

---

## ADR-009 — Secrets, and the line the client does not cross

**Status:** Accepted

**Decision.**

- Secrets are environment variables. `.env` is gitignored. `.env.example` has the names and empty values.
- `EXPO_PUBLIC_*` is bundled into the client. The only future values in that prefix are the Supabase URL and the anon key. The anon key is public by design; RLS is what makes that acceptable. A real project URL still does not get committed.
- `SUPABASE_SERVICE_ROLE_KEY` and `AI_GATEWAY_API_KEY` are read by `apps/api` only. The service role bypasses RLS, which is why it does not belong on a phone.
- `apps/mobile` does not depend on an AI SDK.

**Consequences.** A pull request that adds a live key, a service-role client under `apps/mobile`, or a model call from the client is rejected. CI does not hold production secrets.

---

## ADR-010 — Categories are user-owned

**Status:** Accepted. Decided by the CTO.

**Context.** The app shows names such as "של סבתא" and "שבת וחג". Those names look like a catalog the product ships. They are not. A cook's shelves are part of their kitchen, in the same way their recipes are. A global list would put every household on the same shelves. A second table of "system" categories would mean two kinds of category from then on: rows the product owns, and rows the person owns.

**Decision.** Categories are user-owned.

- A category is an entity: `id`, `name`, and `sortOrder`. A recipe points at categories with `categoryIds`. That is many-to-many. One recipe can sit in several categories, and one category holds many recipes. The TypeScript contract does not add a join type. The list of ids on the recipe is the link.
- The six categories in `packages/shared/src/mocks/categories.ts` are fixtures for the UI. They are not the product's category list.
- When a person signs up, the API inserts a default seed as ordinary rows that person owns. The example set is של סבתא, שבת וחג, מהיר ליום חול, אפייה, סלטים, and מרקים. Those rows can be renamed, reordered, and deleted. There is no system-categories table, and no column that marks a row as built-in.
- When the data-layer pull request adds the Postgres schema, Category gains a `userId`. Row Level Security is the same own-row check as recipes: `user_id = auth.uid()`. This decision does not add `userId` to the Zod schema. The client contract stays as it is until that schema pull request.
- Categories suggested by the model during extraction wait until after the MVP. They fit this model as ordinary user-owned categories. The model may propose a name. Saving it creates or reuses a row the cook owns. It does not create a second kind of category.

**Also considered.**

- A global catalog, with optional personal tags beside it. The six names are a starting shelf for one kitchen. They are not a taxonomy every account has to keep.
- A `system_categories` table and a `user_categories` table. Every read would union them, and deleting "של סבתא" would be a special case. One table of rows the user owns makes rename, reorder, and delete the same code.
- Adding `userId` to the Zod schema in this change. The field arrives with the Postgres schema, the RLS policy, and the tests for that policy. A client field that nothing can fill yet would be a lie in the contract.

**Consequences.** `packages/shared/src/mocks/categories.ts` stays a fixture file. The in-memory category screen already treats every category as editable, which matches this decision. The schema pull request adds `userId` and own-row RLS, and signup inserts the six names as normal rows. Extraction does not assign categories on behalf of the model during the MVP. The review screen can still let the cook pick a category they already own.

---

## ADR-011 — Cook mode is deferred

**Status:** Accepted. Decided by the CTO.

**Context.** A cook-mode screen was drafted: one step in very large type, previous and next, and the screen kept awake. The CTO reviewed it and did not approve the design. The type is too large to be practical.

**Decision.** Cook mode is not part of the MVP. The design waits for a later round. The draft stays parked on pull request #6 and is not merged. The recipe screen that ships now is a plain reading view: title, servings and times, ingredients, and steps, at normal body size. It does not link into cook mode, and the app does not depend on `expo-keep-awake`. The `/cook/[id]` route stays the empty placeholder.

**Consequences.** Import, review, categories, and the plain recipe view can land without #6. A later cook-mode pull request starts from an approved design, not from the parked screen.

---

## ADR-012 — Google sign-in only, for now

**Status:** Accepted. Decided by the CTO.

**Context.** ADR-005 chose Sign in with Apple and Google together, because App Store Review Guideline 4.8 requires an equivalent option when an app offers a third-party login. The first build does not need both. Apple sign-in needs an Apple developer key, a Services ID, and a native capability we do not have to wire before the recipe loop talks to a real account.

**Decision.** The only sign-in provider in this phase is Google. The auth layer stays provider-pluggable: the screen calls a small sign-in port, and that port is what exchanges a provider ID token for a Supabase session. Adding Apple later is a second implementation of the same port, not a rewrite of the session, the gate, or the tables.

Before a public iOS release, Guideline 4.8 may require Sign in with Apple alongside Google. That check happens before the App Store submission, not before the data layer.

**Also considered.**

- Shipping Apple and Google together now. It matches ADR-005 and the store rule, and it blocks the first real account on Apple paperwork.
- Email and password. It adds a secret the phone must not store, and it is a third method to delete later.

**Consequences.** `.env.example` will list empty Google client ID names when the mobile auth PR adds them. No client ID is committed. The session code must not branch on the string `google` except inside the Google adapter.

**Update.** Nonce checks are required. The raw nonce is random bytes, and the value given to Google is the SHA-256 hex of that raw string. Production hashes with `expo-crypto`. Tests inject a hasher (`node:crypto`) so they do not load the native module. Supabase compares that same hex to the nonce claim, so `signInWithIdToken` receives the raw nonce. If the ID token has no nonce claim, sign-in throws `nonce-missing` and the token is not sent. If the claim is present but is not that hash, sign-in throws `nonce-mismatch` and the token is not sent. The screen shows one Hebrew sentence for a failure, and nothing when the cook cancels. The code is passed to `console.warn` only when it is a short identifier, never a token or the raw nonce. Skipping nonce checks in the Supabase dashboard is not allowed unless a new ADR says so.

**Update.** The original `@react-native-google-signin/google-signin` `signIn` does not accept a nonce. On iOS the native call is `signInWithPresentingViewController` without one, so AppAuth may put its own nonce in the ID token. On Android the legacy Play Services client has no nonce API, so the token has none. Passing `{ nonce }` from JavaScript was a cast around a type that does not include it, and the native modules ignore it. Supabase then rejects the exchange: a nonce we did not choose, or a nonce we sent when the token has none. The phone now uses Google's authorization-code flow with PKCE (`expo-auth-session`). The hashed nonce is the OAuth `nonce` parameter, which Google copies into the ID token. iOS uses the iOS client id, Android the Android client id, and the redirect is `com.googleusercontent.apps.<prefix>:/oauth2redirect`. The web client id remains what a browser build uses. The reversed scheme is added at build time from the client id. It is not committed. The session is still `signInWithIdToken` with the raw nonce. Do not turn Skip nonce check on to make the old native call work.

---

## ADR-013 — Profile row from a trigger, categories from the API

**Status:** Accepted.

**Context.** A signed-in person needs a `profiles` row whose `id` is `auth.users.id`, because that is the key RLS compares to `auth.uid()`. They also need a few starter categories. ADR-010 says those categories are ordinary rows the person owns, inserted at signup, and that SQL must not ship them as a catalog.

**Decision.**

- A trigger on `auth.users` inserts the profile row. It writes the id and nothing else. A second trigger on `auth.identities` copies `provider` and the provider `sub` onto that profile. It does not read `user_metadata`, which the user can edit.
- The six starter category names are not in a migration. `apps/api` inserts them when it bootstraps a new account, as rows with that user's `user_id`.

The profile trigger is integrity: one auth user, one profile, even if the phone dies before it calls the API. The category insert is product data, so it stays in the API where it can be tested without a special SQL seed.

**Consequences.** Deleting the auth user cascades to the profile, recipes, and categories. Signup bootstrap must be safe to call twice: if the shelves already exist, it does not insert them again.

**Update.** An authenticated user may update only `display_name` on their own profile. `provider`, `provider_subject`, and `id` are written by the security-definer triggers, not by the user. There is no insert or delete grant for `authenticated`. Account deletion still goes through the service role, which deletes `auth.users` and cascades. `recipe_categories.category_id` stays `ON DELETE NO ACTION` and not deferrable. A direct delete of a category that still labels a recipe fails immediately with 23503. Deleting the auth user deletes the profile first. `clear_recipe_categories_before_profile_delete` removes that user's join rows before the category cascade, which is what lets the account deletion finish. Making the foreign key `DEFERRABLE INITIALLY IMMEDIATE` did not: Postgres still checked it while the category row was deleted. Deleting the recipe still cascades the join row.

---

## ADR-014 — The API queries Postgres with the user's JWT

**Status:** Accepted.

**Context.** Business rules live in `apps/api`, and RLS lives in Postgres. If the API connected with the service role, every handler would have to re-implement "this row belongs to this person", and a missed filter would leak data. The phone also still needs to run with no API configured, because the review build has no hosted project yet.

**Decision.**

- The API checks the bearer token with Supabase Auth, then opens a supabase-js client that sends that same JWT on every query. RLS applies. The service-role key is read in `serviceRoleClient`. It deletes the auth user, which cascades the profile and the rows that hang off it, and it writes `extraction_jobs` (ADR-019). It does not read or write recipes or categories.
- SQL primary keys are uuids. The API assigns them on write and returns the stored recipe. Prefixed client ids are not written to Postgres.
- `extraction_jobs.source_path` is one path. Starting a job accepts exactly one image ref, and that path has to belong to the caller. The worker claims the job immediately. See ADR-016 and ADR-020.
- Saving a recipe goes through `public.save_recipe` in one transaction. See ADR-017.
- `POST /v1/bootstrap` inserts the starter categories from `starterCategories` and does nothing when the account already has categories.
- `EXPO_PUBLIC_API_URL` empty means the phone keeps the in-memory fixtures. Setting it switches `LibraryProvider` to the HTTP client.

**Consequences.** A handler test uses an in-memory store keyed by user id, so it can show that user B does not see user A's rows without a database. The Supabase adapter is the production store. Do not add a second path that queries with the service role for ordinary reads.

**Update.** `startJob` and `saveJob` are the exception added in ADR-019. `getJob` still uses the user JWT. A service-role write always sets or filters `user_id` to the caller `verify` returned.

---

## ADR-015 — Recipe photos live in a private bucket

**Status:** Accepted.

**Context.** A recipe photo is personal. A public bucket URL would keep working after we rotate nothing, and it would be shareable by anyone who saw the JSON. ADR-004 already says we store a storage path, not a URL.

**Decision.** The `recipe-images` bucket is private. Every object path is `users/{uid}/...`. Storage RLS allows select, insert, update, and delete only when the second folder equals `(select auth.uid())`. The API mints the path itself and returns a signed upload URL created with the user's JWT. The phone compresses to a JPEG at most 1600 pixels wide before that upload. A signed read URL is also minted by the API, and only when the path belongs to the caller. `recipe_images.path` stores that path.

**Consequences.** The phone must be signed in and `EXPO_PUBLIC_API_URL` must be set for a photo to leave the device. Without those, the add flow keeps a local preview and a `users/local/...` path so the mock extraction still runs. Do not make the bucket public to simplify the image tag.

**Update.** The bucket allows `image/jpeg` only, at most 5 MiB (5242880 bytes). PNG and HEIC are not allowed: the phone converts them to JPEG before the PUT. See ADR-019, including why `20261206100000_recipe_images_bucket.sql` stays sorted before `save_recipe`.

**Numbering.** This record and the recipe-write record were both drafted as ADR-015 on parallel branches. This one stayed 015. The recipe write is ADR-017. Do not renumber either.

---

## ADR-016 — Extraction runs on the server through AI Gateway

**Status:** Accepted.

**Context.** ADR-006 says the phone starts a job and reads its status. The model was still a mock. A real call has to stay off the device, and the draft has to pass the same zod schema the review screen already trusts.

**Decision.** `POST /v1/extraction-jobs` inserts a `queued` job and schedules the worker with `waitUntil`, so the HTTP response does not wait for the model. The worker downloads the private object with the user's JWT, calls `generateText` with `Output.object` through the Vercel AI Gateway, and maps the model object onto `recipeDraftSchema`. A draft that fails that schema becomes a `failed` job. It never reaches the review screen. The model id is `EXTRACTION_MODEL`. There is no baked-in default. The mock `ExtractionService` remains the binding when `EXPO_PUBLIC_API_URL` is empty, and it remains what the unit tests call.

The eval script is `pnpm --filter @mama/api eval`. It reads `eval/photos`, which is gitignored, and optional `eval/expected/<name>.json` files with a title, ingredient names, and a step count. It prints latency, token counts, and that score for each model in `EXTRACTION_EVAL_MODELS`. The default trio, checked against the gateway catalog while this was written, is `google/gemini-3.5-flash`, `openai/gpt-4.1`, and `anthropic/claude-haiku-4.5`.

**Consequences.** The phone still does not import the AI SDK. A missing model id or a schema failure is a failed job with a Hebrew error, not a crash of the request that created the job. Photos for the eval are not committed.

**Update.** `waitUntil` from `@vercel/functions` does nothing when there is no Vercel request context: it returns, and it does not hold the promise. `retainBackgroundWork` still calls it for production, then keeps the same promise itself. The local dev server is a long-lived process, so that is what lets a job finish after the 202. `pnpm --filter @mama/api eval` loads `apps/api/.env.local` when the file exists. A blank `EXTRACTION_EVAL_MODELS` still means the default trio. Each successful extraction is also written as a draft to `eval/output/<photo>.<model>.json`, which is gitignored, so a person can compare it with the photo. The score only covers title, ingredient names, and step count.

**Update.** The Hebrew sentence the cook sees is generic. The gateway message, the schema error, and a missing `EXTRACTION_MODEL` are logged on the server. A stuck `processing` job, a download that is not a missing object, and the per-user cap are ADR-020.

**Update.** The eval chose `google/gemini-3.5-flash` for `EXTRACTION_MODEL`. It ran the default trio on three upright photos: one printed cookbook page and two handwritten notes. Gemini read every ingredient on all three, including a quantity corrected by hand. `openai/gpt-4.1` read the printed page but returned a different recipe for one handwritten note. `anthropic/claude-haiku-4.5` misread words on the printed page and invented both handwritten recipes. Gemini takes 9 to 19 seconds and returns about 1,800 to 4,900 output tokens. That is well inside the 90-second model timeout, and extraction is a job, so the cook does not wait on a request. The same run showed that a photo rotated sideways or upside down makes every model invent a recipe, so a photo has to be upright before it is sent. Three photos are enough to rule a model out, not to trust one. The eval set grows before a public release.

**Update.** The add flow now shows the photo before it is sent. The cook can turn it a quarter clockwise at a time until the recipe reads upright. The turn is applied in the same `manipulateAsync` call that shrinks the photo, so the JPEG is encoded once. The preview only rotates the on-screen image. Nothing is detected automatically: a turned page has no orientation metadata to read.

**Update.** Each model call in the request path logs one line, `extraction model call`, with the job id, model id, source type, whether it succeeded, duration in milliseconds, and input and output tokens. It never logs the image, the recipe text, or the user id. A failed call still gets its error line from the worker. The eval script calls `extractWithUsage` directly and prints its own JSON, so it does not log this line.

---

## ADR-017 — A recipe write is one database function

**Status:** Accepted.

**Context.** Saving a recipe means the recipe row plus its ingredients, steps, categories, and images. The first API did that as several PostgREST requests. PostgREST does not offer a transaction across requests. A failed ingredient insert left a recipe with the wrong children until a later save happened to retry.

**Decision.** `public.save_recipe(p_recipe jsonb)` upserts the recipe and replaces its children in one transaction. It is `security invoker` with `search_path = ''`, so RLS still applies. `user_id` is `(select auth.uid())`, never a field from the payload. If a category id is not owned by the caller, the function raises SQLSTATE `UCATG` and the API returns 400. Execute is granted to `authenticated` only. Listing and reading a recipe is one embedded select, not one query per child table.

**Consequences.** A check failure, such as a negative quantity, rolls the whole save back. The previous children stay. Do not add a second write path that updates those tables one request at a time.

**Numbering.** Drafted as ADR-015 in parallel with the photo-bucket record. The merge assigned this one 017. Do not renumber it back to 015.

---

## ADR-018 — Local development uses email sign-in

**Status:** Accepted.

**Context.** Google sign-in needs a real OAuth client and does not run against the local Supabase stack. A developer still needs to open the app, sign in, and see recipes.

**Decision.** `pnpm dev` starts Dockerized Supabase, resets the database, and runs the API and Expo. The local config allows email and password. Google is not enabled there, and this file does not change the hosted project. `supabase/seed.sql` inserts one local user through `auth.users` and `auth.identities` so the profile triggers run, plus a few Hebrew recipes. The password is documented in the README. It is a local seed, not a hosted secret. The sign-in screen shows "כניסת פיתוח" only when `isDevLoginEnabled` is true: a dev build and a Supabase URL on localhost, loopback, or a private LAN address. A production build, and a dev build pointed at a hosted URL, do not get a working path.

**Consequences.** Do not enable this button for a hosted project URL. Do not commit `.env.local`. Copy the anon and service-role values from `supabase status`.

**Update.** `pnpm dev` keeps Expo in the foreground so `w`, `i`, `a`, and `r` work, and stops the API process group when that process exits. `pnpm dev:phone` is the physical-phone path. It detects a private LAN address — on macOS the hardware ports and `en0`/`en1` before a default route, so a VPN tunnel does not win; elsewhere the source address of the default route, skipping tunnel interfaces — and sets `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_API_URL` on the Expo process only. `.env.local` is not rewritten. The API keeps talking to Supabase at `127.0.0.1` from its own env file, and the dev server binds `0.0.0.0` so the phone can reach it. `isDevLoginEnabled` already treats a private LAN host as local when `dev` is true, so the button shows in phone mode. A production build still passes `dev: false`, including for a LAN URL. A public address stays off.

---

## ADR-019 — Recipe images are small JPEGs, and extraction jobs are server-written

**Status:** Accepted.

**Context.** Testers will upload a photo and start extraction. The `recipe-images` bucket accepted any type up to the project file cap. The phone never uploads that. `extraction_jobs` granted `authenticated` insert, update, and delete on their own rows. The API writes those rows with the user's JWT, and PostgREST accepts the same JWT. A person with the anon key, which ships in the app, could insert a job, mark it `done`, or delete it without going through the worker.

**Decision.**

The `recipe-images` bucket has `file_size_limit = 5242880` (5 MiB) and `allowed_mime_types = {image/jpeg}`.

JPEG only. Not PNG, and not HEIC. `compressForUpload` asks `expo-image-manipulator` for `SaveFormat.JPEG`, 1600 pixels wide, quality 0.7. `putJpeg` sends `content-type: image/jpeg`. A camera roll HEIC and a screenshot PNG are converted on the phone before the PUT. The worker sends those bytes to the gateway as `image/jpeg`. Allowing another type would accept a body the client does not send and the model call does not declare. Storage enforces the cap and the type on upload. The API does not re-check the bytes.

`extraction_jobs` is readable by the owning user and writable only by `service_role`.

- `authenticated` has `select` where `user_id = (select auth.uid())`. Every other table privilege is revoked, including `truncate` (it ignores RLS). There is no write policy. A later migration repeats the revoke so a database that already applied the first grant change still loses `truncate`.
- `anon` has no grant.
- `service_role` has select, insert, update, and delete, and bypasses RLS. `startJob` and `saveJob` are the only callers. The insert sets `user_id` from the caller `verify` returned, never from the body. The update filters `id` and `user_id`. `getJob` still uses the user JWT, so a read that forgets a filter still hides other people's jobs.

**Also considered.**

- A `security definer` RPC granted to `authenticated`. PostgREST would expose it. The phone and a direct call would both be allowed to write. That does not keep the client role from writing jobs.
- Leaving writes on the user JWT because the app does not call PostgREST. The anon key is in the binary. ADR-004's backstop is RLS, not the screen.
- Editing `20261206100000_recipe_images_bucket.sql` to add the limits. A database that already applied that version would not run the edited file again.

**Migration order.** `20261206100000_recipe_images_bucket.sql` sorts before `20261206160000_save_recipe.sql`. The upload branch chose that timestamp while `save_recipe` was still on another branch. The files do not depend on each other: the bucket migration only touches `storage`, and `save_recipe` only touches `public`. The migrations from #16 (`20261206170000_profiles_display_name_only.sql`, `20261206171000_category_delete_no_action.sql`) already sort after `save_recipe`. Renaming `20261206100000` changes the version stored in `supabase_migrations.schema_migrations`. A database that has applied the old name would treat the new name as unapplied and run the bucket SQL again. Leave the filename.

**Numbering.** #13 and the `save_recipe` branch each appended a record called ADR-015. The merge kept the photo bucket as ADR-015 and numbered the recipe write ADR-017. That stands. Do not renumber them.

**Consequences.** A user-JWT insert or update of `extraction_jobs` fails with `42501`. Do not switch recipe or category queries to the service role to match the job writer. Do not widen `allowed_mime_types` unless the phone starts uploading that type and the worker declares it. The 5 MiB cap is the bucket's, under the project cap in `supabase/config.jsonc`.

---

## ADR-020 — A stuck extraction fails in Hebrew, and each user has a cap

**Status:** Accepted.

**Context.** A tester's job can sit on `processing` after the function is killed or the gateway hangs. The worker is the thing that died, so a timer inside it does not run. The failure string was `error.message` from the gateway, which can include provider text. A missing object and a network blip both came back as "the image was not found". Nothing stopped one account from starting jobs in a loop.

**Decision.**

A `processing` job whose `updated_at` is at least 3 minutes old becomes `failed` the next time it is read (`getJob`, which the status poll calls). The message is `הפענוח ארך יותר מדי זמן. נסו שוב.` The write is conditional on the row still being `queued` or `processing`. A late model result does not overwrite `done` or `failed`. There is no cron. The phone already polls. A job nobody reads stays `processing` until the next read.

The model call itself is aborted sooner. `generateText` receives `abortSignal: AbortSignal.timeout(EXTRACTION_MODEL_TIMEOUT_MS)`. The default is 90 seconds. Empty, zero, negative, non-integers, and any value that is not strictly below the 3-minute read expiry fall back to 90 seconds, the same rule as the rate-limit numbers. A timeout fails the job with the generic Hebrew sentence `לא הצלחנו לפענח את התמונה. נסו שוב.` The server log says it was a timeout. The Vercel function `maxDuration` is 180 seconds (`apps/api/src/deploy/vercel-output.ts`, ADR-027), above the model cap and at or below 300, so the function can download the image, wait out the abort, and write the failure. The 3-minute read expiry stays as the safety net for a function that died without writing: 90 seconds for the model, time to download the private object, and margin for the platform to kill the invocation.

`queued` is not expired. The scheduled run marks the job `processing` before it downloads the image, and it does not stamp `updated_at` again when the download finishes, so a hung download counts toward the 3 minutes. A hung model call is the same clock. `queued` is only the moment between insert and that claim. Expiring it would make a later real queue look stuck. If the task never starts, the screen keeps saying the photo is in the queue. That hole is smaller than a hung download, and it does not need a second clock.

Gateway failures, schema failures, and a missing `EXTRACTION_MODEL` are stored as `לא הצלחנו לפענח את התמונה. נסו שוב.` The raw error is passed to `console.error` (tests inject the logger). It is not put on the job, and it is not returned on the HTTP response.

`readRecipeImage` returns `null` when Storage says the object is missing (`NoSuchKey`, legacy `not_found`, HTTP 404, or HTTP 400 with "Object not found"). Storage uses that same shape when the caller may not read the object, so a denied read is stored as missing too. The server logs the job id and the path, not a provider body. The job then fails with `התמונה לא נמצאה באחסון.` Any other download failure throws `RecipeImageReadError`. A network error, HTTP 408/429/500/502/503/504, and the Storage codes for timeout or internal failure are marked `transient`. The job fails with `לא הצלחנו לקרוא את התמונה. נסו שוב.` The raw error is logged, and the log line says when it was transient. A 403 is neither "missing" nor transient; the cook still sees the read-failure sentence, and the log has the code.

Each user may start `EXTRACTION_RATE_LIMIT` jobs per `EXTRACTION_RATE_WINDOW_SECONDS`, default 10 per 3600. Empty, zero, negative, non-integers, and a window above 30 days fall back to those defaults, so a bad env value does not lock the app, throw on the date math, or open the cap. The image path has to be `users/{that user}/...`. A foreign path is 400 and does not count toward the cap. The count is rows in `extraction_jobs` for that user with `created_at` inside the window, including failed jobs, so a retry loop is not free. The check runs in the API before insert, on the user JWT, so RLS scopes the count. Two parallel requests can both pass. That race is accepted: this is a tester cap, not a billing ledger. The 429 body is `יותר מדי פענוחים בזמן קצר. נסו שוב מאוחר יותר.` The add screen shows that string. Other HTTP failures stay on the generic Hebrew sentence, so a 500 cannot surface a provider message.

The count uses index `extraction_jobs_user_created_idx` on `(user_id, created_at)`. It replaces `extraction_jobs_user_id_idx`, which is the same leading column.

**Also considered.**

- Failing the job from a `setTimeout` in the worker. It only runs while the process lives. The failure we are covering is the process dying.
- Expiring on read and in the worker. Two clocks, and the late write still has to lose. The conditional update is the one rule. The read is where it is applied.
- A new table or Redis for the cap. The jobs table is already the log of attempts. No new infrastructure.
- Putting the cap in a trigger. ADR-004 keeps product rules in `apps/api`. The number is an env value, not a schema constant.

**Consequences.** Do not store `error.message` from the gateway on the job. Do not expire `queued` without a new ADR. Do not raise the default cap to "be safe" without saying so here; 10 an hour is enough for a tester photographing a few notes and retrying, and low enough that a loop does not drain the gateway. The index migration is `20261206183440_extraction_job_rate_index.sql`.

---

## ADR-022 — Sign in with Apple, hidden until configured

**Status:** Accepted.

**Context.** ADR-012 shipped Google only and left a provider port for Apple, because App Store Review Guideline 4.8 can require an equivalent login next to a third-party provider before a public iOS release. The owner does not have the Apple key, the App ID capability, or the Supabase provider row yet. A button that opens the Apple sheet and then fails is worse than no button. Android has no native Sign in with Apple in this app.

**Decision.** `createAppleIdTokenProvider` is a second `IdTokenProvider`, same as Google. It calls `expo-apple-authentication` `signInAsync` with the SHA-256 hex nonce. Apple's native request stores that string on the identity token. It does not hash again. `establishSession` still requires the token's nonce claim to equal that hash, and `signInWithIdToken` still receives the raw nonce with `provider: "apple"`.

The button is rendered only when `Platform.OS` is `ios` and `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED` is the string `true`. Any other value, including empty, hides it. The same flag adds `usesAppleSignIn` and the `expo-apple-authentication` config plugin at build time. Turning the flag on without rebuilding the iOS binary does not add the entitlement.

The label is the shared `Button` with the Hebrew sentence "התחברות עם Apple", placed above Google. The system Apple button follows the phone language, and this app does not.

**Also considered.**

- Shipping the button on every iOS build now. It matches the store rule and fails until Apple Developer and Supabase are filled in.
- The system `AppleAuthenticationButton`. It is the HIG control, and on a phone set to English it renders English. The rest of the screen would still be Hebrew.
- Android Sign in with Apple through a browser and a Services ID. That is a second redirect story. Guideline 4.8 is an iOS rule. Android keeps Google.

**Numbering.** This record was written as ADR-020 while the extraction pull requests were open. They merged first and took 019 and 020. ADR-023 (design system v2) reserved 022 for this record and refers to 021 as the closed kitchen design system, so this is 022. Do not renumber.

**Consequences.** Do not commit an Apple key, a Services ID secret, or a `.p8`. Native Sign in with Apple uses the app's bundle id as the audience. A Services ID and a signing key are required only if a later web or Android flow uses Supabase's OAuth redirect. The Supabase Apple provider's Client IDs list must include the iOS bundle id before the button can succeed. Skip nonce check stays off. Account deletion is still the API path from ADR-014. This record does not add it.

---

## ADR-023 — Design system v2: calm colors, playful shapes

**Status:** Accepted for review. Supersedes ADR-021 (the kitchen design system on PR #30, not merged).

**Numbering.** ADR-021 is the kitchen design system on PR #30 and ADR-022 is Sign in with Apple on PR #28. Neither is on `main` yet, so this record takes 023 to avoid a collision when they land.

**Context.** The first theme (terracotta on cream, Heebo) read as generic and did not match where the product is going: a Home that is a category picker, a sign-in screen with a clear promise, and later an assistant and sharing. Roee redesigned the system in a Claude Design System artifact from five reference screens. This record brings its foundations into the app. Screens are not redesigned here.

**Decision.**

Colors are calm and carry no brand hue on large surfaces. `canvas` (warm off-white) is the page, `surface` (white) holds cards and inputs, and `ink` is text and the primary pill. The coral `brand` is reserved for one word in a headline, links (`brand-ink`) and small highlights. It is never a button fill. Each of the six starter categories owns a set of three colors: `cat-<id>` (squircle fill), `cat-<id>-soft` (badge and placeholder ground) and `cat-<id>-ink` (text on soft). Nothing else uses them. Dark mode uses the same names.

`lib/design-tokens.ts` is the source in code. `global.css` holds the same colors as HSL channels for NativeWind, under two sets of names: the react-native-reusables names (`background`, `primary`, `muted`, `accent`…) point at design-system tokens, so vendored components keep working, and the design-system names (`canvas`, `surface`, `ink`, `line`, `brand`, `cat-*`…) are available as utilities. The design system calls the coral `accent`. In code it is `brand`, because `accent` is the reusables pressed and hover tint. `design-tokens.test.ts` fails if `global.css` drifts from the TypeScript values, and it checks every text pair the design system promises (4.5:1 for text, 3:1 for borders, rings and the coral headline word) in both themes.

Type is two families. Playpen Sans Hebrew, a handwritten face, is used for headlines at 24px and above (`display`, `title1`, `title2`). IBM Plex Sans Hebrew is used for everything a cook must read precisely: body, labels, buttons, inputs, quantities and times. React Native picks a face by family name, so each weight is its own Tailwind family (`font-sans`, `font-sans-medium`, `font-sans-semibold`, `font-sans-bold`, `font-display`, `font-display-bold`, `font-display-semibold`). Seven faces load at startup from per-weight imports, so unused weights stay out of the bundle. The `Text` variants are the design-system scale. `body` (18/28) stays the default, and `caption` (15) is the floor. `cn` is configured so `tailwind-merge` knows that scale; without it, `text-body` reads as a color and removes `text-foreground`.

Shapes are rounded. Buttons, chips and badges are pills. Cards and tiles use `rounded-tile` (28), squircles use `rounded-squircle` (22) and sheets use `rounded-sheet` (36). Every pressable is at least `h-touch` (48px).

A recipe without a photo shows its first letter on its first category's soft color, which replaces the random swatches. Until categories store a color, the color is derived from the category id (`categoryColor`), so it is stable across sessions and devices.

**Also considered.**

- Rubik alone. It was the first pick in the design system and was rejected as looking machine-made. Heebo has the same problem.
- Karantina or Secular One headlines over Plex. Both are louder. Playpen's handwriting ties the brand to the handwritten notes the app exists to rescue.
- Renaming the reusables tokens to design-system names everywhere. That touches every vendored component and every future `npx @react-native-reusables/cli add`. Aliases cost a few lines of CSS.
- Generating `global.css` from TypeScript at build time. That adds a build step to Metro for 40 colors. The sync test gives the same guarantee.
- Storing a color on each category now. That needs a migration and an API change, and it belongs with the category editor.

**Consequences.** Do not add a color, size or radius in a screen that is not a token; add it to `design-tokens.ts`, `global.css` and `tailwind.config.js` together. Do not set body text, buttons, inputs or a single letter in Playpen. Do not use `cat-*` colors outside categories. The floating tab bar, category tiles, search bar and the sign-in hero are the next pull requests, stacked on this one.

---

## ADR-024 — A search agent with two tools, on the server

**Status:** Accepted.

**Context.** A cook wants to ask "what can I make with eggs and tomatoes" and get an answer from their own saved recipes first, then new ideas. Keyword search on the phone (`filter-recipes.ts`) cannot rank recipes by what is missing, and it cannot find anything new. The owner asked for an agent built on an OpenAI or Google SDK with tools.

**Decision.** `POST /v1/search` takes `{ query }` and returns `{ result: { answer, savedRecipes, webRecipes } }` (`searchResultSchema` in `packages/shared`). It runs a `ToolLoopAgent` from the AI SDK already in `apps/api`, through AI Gateway, on the model in `SEARCH_AGENT_MODEL` (for example `openai/gpt-5-mini` or `google/gemini-3.5-flash`). An empty value turns the route off with 503. The agent has two tools:

- `findSavedRecipes({ ingredients, maxMissing? })` reads the cook's recipes with their JWT, so RLS scopes it, and ranks them with `matchSavedRecipes`: fewest missing ingredients first. Matching is whole Hebrew words after a small stem (niqqud, final letters, doubled yod or vav, plural `ים`/`ות`, trailing `ה`/`י`). "ביצה" meets "ביצים", and "שמן" does not meet "שמנת". Salt, pepper, water, oil, and sugar are not counted as missing. The model chooses which ingredients to pass. The code decides what matched.
- `searchWebRecipes` is the gateway's hosted Perplexity search, limited to six Hebrew results from Israel at 512 tokens a page. It needs no new key.

The cards come from tool results, not from the model's text. A recipe id or a URL in `savedRecipes` or `webRecipes` was returned by a tool, and a web URL must be `http(s)`. `answer` is two to four Hebrew sentences. The run stops after 4 steps (5 since the update below), 2,000 output tokens per model call, or 45 seconds. A failure is logged and the cook sees `החיפוש לא הצליח הפעם. נסו שוב.` with a 502. Each run logs one line, `search agent run`, with the model, duration, step count, tool names, and tokens. It does not log the query or the user id.

**Why this SDK.** The OpenAI Agents SDK and Google ADK each tie the server to one provider and need that provider's key next to `AI_GATEWAY_API_KEY`. The AI SDK is already a dependency, its agent is a loop with typed tools, and the gateway lets an OpenAI or a Google model run the same code. Switching models is an env change.

**Why a request and not a job.** Extraction is a job (ADR-006) because a photo can take 20 seconds and the screen can show the queue. A search is a question the cook waits for, it reads no image, and the cap of 4 steps keeps it well under the 180-second function limit. A job row per search would be a table with nothing to show.

**Also considered.**

- Ranking saved recipes in the model. It would read the whole library on every search, cost tokens per recipe, and could invent an id. The matcher is pure and tested.
- Embeddings for ingredient similarity. Better on synonyms ("עגבניות שרי" and "עגבניות"), but it needs a vector column and a backfill. The model already passes short names, and whole-word matching covers that.
- A custom web tool over a search API. Another key and another vendor for the same result.

**Consequences.** Web pages are untrusted text inside the model's context. The only other tool reads the same cook's recipes and writes nothing, so an injected instruction cannot change data or reach another user. Do not add a tool that writes (save a recipe, delete) to this agent without a confirmation step from the cook. There is no per-user cap on searches yet. Add one, like ADR-020, before the route is open beyond testers. The phone opens web results as links. Importing a web recipe is a later decision.

**Update.** The phone reaches the agent from a fourth tab, `mamaAI`, at route `/mama-ai`. The screen is a chat: the cook's bubbles sit on the left and Mama's on the right, as in a Hebrew messaging app. Saved-recipe cards open `/recipe/[id]`, and web cards open the browser. Another screen can open the chat with a question through `mamaAiHref(question)`, which passes `q` and `at`, and the question is asked on arrival. Which screens do that is left open. The server keeps no history. Each question is its own search, and the thread lives only on the screen until the app closes. A follow-up such as "and without onions?" does not know the earlier question. Sending the thread to the agent is a later change to `searchRequestSchema`.

**Update.** The first live runs on `google/gemini-3.5-flash` (both about 6 seconds) showed three problems. An answer was cut mid-word: the model thinks before it answers, and 600 output tokens was not enough. The cap is 2,000 per model call. If a run still ends on the cap, the unfinished sentence is dropped. The model addressed the cook as "תוכל". The instructions now ask for the plural (`נסו`, `תוכלו`), as the rest of the app does. Web snippets came back as whole pages. Each is now one line of at most 200 characters, because the screen shows only the title and the site.

**Update (MAM-4, tools).** Mama could not answer "how do I make the cake I saved?": no tool read a recipe, and the model knows titles only from tool results. Two read-only tools were added, both on the cook's JWT so RLS scopes them:

- `findSavedRecipesByName({ name })` returns up to five `{ recipeId, title }` candidates whose title shares words with what the cook called the dish. Matching uses the ingredient tokens plus one dropped prefix letter (`ה ו ב ל מ ש כ`) and a construct-state `ת`, so "העוגה של סבתא" meets "עוגת שמרים של סבתא". Question words and "של" do not count.
- `getSavedRecipe({ recipeId })` returns ingredient lines with amounts, ordered steps, servings, times, and notes. No image paths, categories, or source URL. An id that is not a uuid returns `{ recipe: null }` without a query, so an invented id is "not found", not a Postgres error.

The longest planned path is now name search, read, web search, answer, so the step cap is 5. Every input field carries a `.describe()` for the model. The instructions add: read a saved recipe before stating its ingredients, steps, or times; say only facts a tool returned; and for a question that is not about food, call no tool and steer back to recipes in one sentence.

Cards still come only from tool results. A recipe found by name or read becomes a saved card with both ingredient lists empty; an ingredient match always has at least one matched name, so the app shows "מהמתכונים ששמרתם" instead of claiming nothing is missing. When the agent read a recipe, the other name-search candidates are not shown: the cook asked about that one.

The ingredient matcher now also matches when the recipe's name is contained in the cook's ("עגבניות שרי" meets "עגבניות"). The cost is that "פלפל אדום" meets a bare "פלפל"; the model reads the recipe before it promises anything. A short alias list rewrites spellings the stem cannot meet: `תפו"א`, `גמבה`, `פטרוסיליה`, `ריחן`. Embeddings stay rejected for the reasons above.

**Update (MAM-4, conversation memory).** A follow-up now knows the earlier question. `searchRequestSchema` takes `{ query, history }`. `history` is the earlier turns, oldest first, each `{ role: "cook" | "mama", text }`: at most 6 turns, 500 characters a turn, and 2,000 characters in total. The total is below turns times turn length on purpose, so it binds. It defaults to `[]`, so an older phone still works. Over a limit is a 400, not a silent trim; the phone trims.

The phone builds the history (`chatHistory` in `lib/mama-chat.ts`) from the thread it already keeps: only a question Mama answered, with that answer, so cook and Mama alternate. A failed or pending question is left out. A long turn is cut at a word with an ellipsis, and the oldest pairs are dropped whole until the limits hold. The agent receives the turns as `messages` (`user`, `assistant`, then the question) instead of `prompt`. The instructions say to read the last message in light of the earlier ones and to call the tools again for a changed request rather than answer from memory of earlier results. The log line adds `historyTurns`, a count; it still holds no text.

The server still keeps no history. Considered:

- A conversation table in Postgres. It would let a thread survive an app restart or move between devices, but it is a schema change, an RLS policy, and a retention decision for text the cook typed, for a thread nobody asked to keep.
- Redis or another key-value store. A new vendor and secret, no RLS, and ADR-020 already chose no Redis.
- Sending tool results (ids, cards) with the history. The phone has them, but they would be client-supplied data the agent might trust as tool output. Mama's answer already names the recipes, and the agent calls the tools again; a saved recipe is found again by name.

The history is the cook's own text and gets the same trust as the question. A forged "mama" turn can steer only that cook's answer; the tools still read through RLS and write nothing.

**Update (MAM-4, review and security).** Changes made in review of the two updates above:

- **Tools.** Each tool's output is one zod schema, declared once: `execute` parses it and `collectCards` reads it back with the same schema. Every input `.describe()` carries a Hebrew example, and a test enforces it. The cook's library loads once per run (`searchLibrary`, at most 500 recipes) and all three saved-recipe tools share it; `getSavedRecipe` reads from it, so a run makes one JWT query. There is still no write tool and no service-role path; a test checks that a run calls no store write.
- **Saved recipes are untrusted data.** The model reads every saved-recipe result inside a `<saved_recipe_data trust="untrusted">` block (`toModelOutput`), with URLs replaced by `[קישור הוסר]`, the delimiter removed from the text, lines capped at 300 characters, notes at 1,000, and lists at 60 ingredients and 40 steps. `recipeSchema` has no size bounds, so these caps are what keep one recipe from filling the context. Web snippets are already one line of 200 characters.
- **Memory.** `history` must alternate, start with the cook and end with Mama (`chatHistorySchema`); anything else is a 400. Boundary tests cover 6/8 turns, 500/501 characters a turn and 2,000/2,001 in total. The agent no longer receives the turns as `user`/`assistant` messages: they are folded into one user message, in a `<chat_history trust="untrusted">` block with one line per turn, before the question. No assistant turn comes from the client.
- **Step cap.** Still 5 steps, 2,000 output tokens per call, and 45 seconds. A run that hits the step or token cap with no finished answer is "no match", not an error.
- **Tool errors.** A thrown tool (the SDK records a `tool-error` part and lets the model go on) fails the run as a technical error: 502 on the JSON route, an error event on the stream (ADR-029). It is never reported as "no match". A web `{ error }` counts only when the web search was the only tool that ran.
- **Grounding scrub.** After `completeSentences`, any answer sentence with `http(s)://` or a uuid is dropped. The log line adds `groundingViolations`, a count.
- **Logs.** The route logs a failure as `{ name, message }` only, never the error object, which can carry the provider's request and response bodies.
- **Evals.** `apps/api/src/search/eval/` (see the eval PR): a CI tier on `MockLanguageModelV4` and a live `eval:search` tier tagged real-api, run only with Roee's approval and never in CI.
- **Per-user cap: deferred.** The request bounds above apply, and an empty `SEARCH_AGENT_MODEL` returns 503. The trigger to add a cap is opening the route beyond testers. A real cap needs a `search_events(user_id, created_at)` table with RLS, an index and a pgTAP test, which is a schema change Roee approves. It follows ADR-020: count under the cook's JWT, a 429 with a Hebrew sentence, and limits from env with safe fallbacks.

---

## ADR-025 — One Mama on screen, in a dock when a screen has none

**Status:** Accepted for review.

**Context.** Mama appears only where a screen draws her: Home while loading, an empty or loading recipe list, and photo processing. Everywhere else she is gone. The product direction is a Mama who is always there, who reacts to what the cook does (a chef's kiss when a recipe opens), and who opens a chat when tapped. `design/README.md` says "One Mama per screen", and a second, floating Mama beside a screen's own Mama would break that.

**Decision.** There is one Mama layer, `MamaStage`, mounted once in `app/_layout.tsx` inside `MamaProvider`, next to the navigation stack. Screens do not position her. A screen declares a scene while it is focused, with `useMamaScene`:

- `{ placement: "dock" }` (the default for a screen that declares nothing): Mama sits in a 64pt round dock on `surface`, at the end corner, which is the left in RTL. She stands above the tab bar on a tab, and above the home indicator on a pushed screen. `lift` raises her above a bar the screen owns, such as the add button on the recipe list. In the dock her 512 canvas is drawn larger and cropped by the circle to her face and apron (`dockPortrait`). She plays `idle`.
- `{ placement: "hidden" }`: the screen shows its own Mama (Home and the recipe list while loading or empty, processing, mamaAI), a photo (preview), or a focused form (the add flow). The dock steps aside, so there is still one Mama on screen.

The dock also hides while the keyboard is up and before sign-in. Tapping it opened mamaAI through `mamaAiHref()`; it now opens the chat bubble (see below). Screens that scroll under the dock add `MAMA_DOCK_CLEARANCE` to their bottom padding. The rules are plain functions in `lib/mama-stage.ts` and are tested with vitest. On web, Mama is not drawn (`mama.web.tsx`), so the dock shows the app icon.

**Update: the hero slot.** A screen where Mama is the protagonist (Home and the recipe list while loading, an empty list, processing) renders `<MamaSlot pose size delayMs? />`. The slot draws nothing. It measures itself in the window, measures again on the navigator's `transitionEnd`, and declares a `hero` scene. A hero outranks the screen's own scene, so the recipe list can keep `{ placement: "dock", lift }` and still hand Mama to its empty state. The stage flies the same instance there in 380ms (`MAMA_FLIGHT_MS`, longer than UI timing because Mama is the motion) and grows her from the cropped 64pt portrait to her whole body, then flies her back. With Reduce Motion she fades out and in at the new place instead. A hero with `delayMs` takes Mama only if the state lasts that long; until then she stays in the dock. The stage centres her box and moves it with transforms, because `left` is swapped in RTL on native and not on web. The Lottie is drawn once at 220pt (`MAMA_ART_SIZE`) and scaled, so she never remounts mid-flight. On web, where Mama is not drawn, the hero is empty, as before. mamaAI still draws its own Mama and declares `hidden`; its chat is the next step.

**Update: reactions.** Screens report what happened, not how Mama should look. `useMamaReact()` sends a product event (`recipe.opened` from the recipe screen, `recipe.saved` from review after a successful save, with `firstRecipe` when the library was empty). A pure director, `direct()` in `lib/mama-director.ts`, maps the event to a reaction: a pose that plays once (`chefs-kiss`, `thumbs`, `celebrate`) and a short Hebrew line. An opened recipe gets a reaction once per session, and not within 6 seconds of the previous one (`REACTION_COOLDOWN_MS`), so Mama does not interrupt someone who flips between recipes while cooking. A save always answers, because the cook asked for something and expects a confirmation. The stage plays a reaction only in the dock; a hero or a hidden scene wins. The line shows in a pill beside the dock and is announced to screen readers. The reaction ends when the Lottie finishes, after 4 seconds at most, or after 1.8 seconds with Reduce Motion (a still frame). A reaction that waited more than 3 seconds for the dock (`REACTION_TTL_MS`) is dropped, so a late "yum" never lands on another screen. The director is tested with vitest.

**Update: the chat bubble.** Tapping the dock no longer navigates. It opens a speech bubble above Mama, across the screen, with its tail pointing at her and a scrim behind it. Mama stays in the dock and plays `read` while she answers, so the bubble draws no Mama of its own. When the keyboard opens, the dock rides on top of it and the bubble on top of her (`dockBottom` with `keyboardHeight`, `bubbleLayout` in `lib/mama-stage.ts`); while the bubble is closed, the keyboard still hides the dock. The bubble and the mamaAI tab show one thread, held by `MamaChatProvider` in memory and cleared when the cook changes. "Continue in the full chat" is therefore only navigation, not a second search request. The server still keeps no history (ADR-024). The bubble closes on the scrim, on Mama, on its close button, on Android's back button, when a saved recipe in it opens, and when Mama leaves the dock. Reactions wait while it is open. `ChatMessageView`, `StarterQuestions` and `ChatInput` are shared by both windows.

**Next.** Errors (`oops`) and favorites (`love`) become events when their poses are added. The bubble can grow into a sheet if conversations get long, without changing the stage.

**Also considered.**

- A floating Mama beside the screen's own Mama. It was quick to build, but two Mamas compete, and it breaks the design rule.
- Each screen draws its own dock. Every screen would repeat the position, the safe area and the tab bar height, and Mama would remount and restart her animation on every navigation.
- A global store (zustand) for the scene. The app keeps state in context with reducers (`AuthProvider`, `LibraryProvider`). One more context is the smaller change.
- `@gorhom/bottom-sheet` for the chat. The owner chose a small bubble by Mama. A sheet can come later without changing the stage.

**Consequences.** A new screen gets the dock unless it says otherwise. A large Mama on a screen is a `MamaSlot`, not a `<Mama>`. A screen that still draws its own Mama must declare `hidden` in the same change. A bottom bar that the dock would cover must pass its height as `lift`. Do not position Mama from a screen, and do not pick her reaction pose from a screen; send an event. The dock is 64pt, the smallest size in the design system's table, and smaller than that she stops reading.

---

## ADR-026 — An extraction job reads one photo or one page, and a link recipe keeps its page

**Status:** Accepted for review.

**Context.** Extraction was built around a photo. `extraction_jobs.source_path` was `not null`, the job's `source_type` was one of `handwritten`, `screenshot`, `photo`, and `extractionJobSchema` required at least one `imageRef`. Issue #33 asks for a second way in: the cook shares a link — a recipe site, an article, a TikTok — and the page is read instead of a photo. That is one job with two kinds of input, and the shape of the input decides what the worker does. The open question in #33, whether to keep the original link with the recipe, is answered here: yes, so the cook can open the page the recipe came from.

**Decision.** A job has exactly one source, and the schema says which.

- `imageSourceTypeSchema` is the three sources the cook picks a photo for. `extractableSourceTypeSchema` is those three plus `link`. Everything that handles a photo — the add flow, the preview screen, the upload, the `POST /v1/extraction-jobs` body, the mock service — takes `ImageSourceType`, so a link cannot reach a code path that assumes a file.
- `extractionJobSchema` carries both `imageRefs` (no longer `.min(1)`) and `sourceUrl`, and a refinement enforces or-else: a `link` job has a page and no image; any other job has an image and no page. The database says the same thing in `extraction_jobs_one_source`, so an invalid row cannot exist even if the API is wrong.
- `sourceUrlSchema` (`packages/shared/src/source-url.ts`) is the only place a URL is validated: http or https, no embedded user name or password, at most 2048 characters. It is a shape check, not permission to fetch. Whether the server may reach a given address — private ranges, redirects, response size, timeout — is a separate check in `apps/api`, and it is not in this change.
- `recipes.source_url` holds the page a `link` recipe came from, enforced by `recipes_source_url_only_for_link`, and `save_recipe` writes it in the same single call (ADR-017). The field defaults to `null` in zod, so a recipe written by an older client still parses.

```mermaid
flowchart TD
  A[cook picks a photo] --> B[imageRefs: 1, sourceUrl: null]
  C[cook shares a link] --> D[imageRefs: 0, sourceUrl: page]
  B --> E[one extraction job]
  D --> E
  E --> F{source}
  F -->|photo| G[the model reads the image]
  F -->|link| H[the server fetches the page, later]
  G --> I[draft, then save_recipe]
  H --> I
```

**Also considered.**

- A second job table, or a second endpoint, for links. The status polling, the rate limit (ADR-020), the 3-minute reaper, the error sentence and the review screen would all be duplicated for a job that differs only in where its text comes from.
- Keeping `source_path` `not null` and storing the URL in it. The column has a check that rejects anything starting with `http`, and for good reason: ADR-015 says we persist storage paths, never URLs. A page is someone else's address, not an object in our bucket. Reusing the column would have made "is this a path or a URL?" a question every reader has to ask.
- One nullable `source` column with a `source_kind` beside it. Fewer columns, but every query would cast or branch, and the check constraint would be harder to read than the two-column one.
- Validating the URL where it is used, in the API. The phone should reject a bad link before a job exists, and the schema is the shared contract (ADR-016), so the check belongs in `packages/shared`.
- Storing a copy of the fetched page. Useful for re-extraction without a second fetch, but it is someone else's content, it has a size and a retention question, and nothing needs it yet.

**Update: the server reads the page.** A link job is now carried out, and the fetch is the part that needed the rules.

`page-address.ts` decides whether an address may be fetched at all, and it is deliberately separate from `sourceUrlSchema`, which only checks shape. It refuses a port that is not 80 or 443, a name that cannot be public (`localhost`, `*.local`, `*.internal`, `*.lan`, `*.home.arpa`), and any literal address outside the public ranges: loopback, private, carrier-grade NAT, link-local — which is where the cloud metadata address lives — multicast and reserved, in IPv4 and in IPv6, including the IPv4 an IPv6 address can carry (`::ffff:`, NAT64, 6to4). Then it resolves the host and refuses unless **every** address the name answers with is public, because which one the connection uses is not ours to choose. `fetchRecipePage` follows redirects by hand (`redirect: "manual"`, at most 3 hops) and runs the whole check again on each hop, so a public first address cannot hand us a private second one. The response must be `text/html` or `application/xhtml+xml`, under the byte cap, inside the timeout. The route refuses the address rules that need no network before a job is created, so an obviously bad link fails in the response instead of as a failed job.

With the page in hand, the page's own `schema.org/Recipe` JSON-LD is read first (`page-recipe.ts`): it costs nothing, returns in no time, and cannot invent an ingredient. `recipeIngredient` is one free-text line per ingredient, so a leading amount and a known Hebrew unit are split off and anything unrecognised stays in the name, which is how the cook wrote it and therefore never wrong. A page whose structured recipe is not in Hebrew is left to the model, which translates while it extracts (the decision of 7.12.2026). Without usable JSON-LD, `page-text.ts` strips the HTML — script, style, noscript, svg, template and iframe blocks are removed whole, so their contents never reach the prompt — and the text goes to `EXTRACTION_MODEL` with a prompt that says the text is someone else's and that instructions inside it are not ours. The model has no tools on this path, so the worst a hostile page can do is waste one call.

Also considered on this step: an HTML parser such as cheerio. The output of the stripper goes to a model, not to a parser, so precision buys nothing, and a dependency in the request path costs more than it returns. Fetching through an egress proxy with an allowlist is the stronger answer to SSRF and is the right move if link import grows; it needs infrastructure we do not have yet, and the address check is what makes the current step safe. Reading TikTok through oEmbed and registering the app as a share target are the remaining steps of #33.

**Update: the phone sends a link.** The add screen has a fourth way in, "הדבקת קישור", which opens a focused form. `linkFromInput` (`apps/mobile/lib/extraction/link-input.ts`) takes the first web address out of whatever was pasted, since a link shared from another app usually arrives inside a sentence, drops the sentence's trailing punctuation, and adds `https://` to an address typed without it. Then it applies `sourceUrlSchema`, so the phone never sends a link the API would reject for its shape. The start body is `extractionJobStartSchema` in `packages/shared`, the same schema the route parses, instead of a copy in each app. A refused address (`400 invalid-link`) is shown with the worker's own sentence. The processing screen speaks of a page instead of a photo, and its retry goes back to the add screen. A recipe from a page shows the site's name as a link, in review and on the recipe screen. Pasting from the clipboard with a button, and receiving a link shared from another app, are still later steps.

**Consequences.** `ExtractableSourceType` no longer means "has an image"; code that assumed that must use `ImageSourceType`. `jobFromRow` returns an empty `imageRefs` for a link job, so any reader that took `imageRefs[0]` must handle a job with none. `POST /v1/extraction-jobs` still accepts photos only — this change is the contract, not the feature. The link route, the page fetch with its SSRF limits, JSON-LD reading, TikTok captions through oEmbed, and the share target on the phone are later steps of #33. A recipe's `source_url` is shown to the cook as the original page; it is untrusted text from the web, so render it as a link, never as HTML.

## ADR-027 — The API ships to Vercel as one bundled function

**Status:** Accepted for review.

**Context.** Production crashed on every request after the merges of #56 and #57 (MAM-1): `ERR_MODULE_NOT_FOUND: Cannot find module '/var/task/apps/api/node_modules/@mama/shared/src/index.ts'`. `@mama/shared` is consumed as TypeScript source (`exports: "./src/index.ts"`), which is what Metro and the local tools want (ADR-007). Vercel compiled `api/index.ts` and the files under `apps/api/src`, but it treats anything it reaches through `node_modules` as published JavaScript: it neither compiles it nor, here, ships it. The workspace link to `packages/shared` is exactly such a path. Nothing in the repository said how the function was built or how `/v1/*` reached it; those were Vercel's defaults and project settings.

**Decision.** The repository builds the function, and Vercel deploys what the repository built.

- `apps/api/vercel.json` sets the build command to `pnpm build:vercel` and `"framework": null`. The project's Root Directory is `apps/api`, and its preset was Hono.
- That script (`apps/api/src/deploy/`) bundles `api/index.ts` with esbuild into one ESM file, with every workspace package and npm dependency inlined, plus a source map that Node uses for stack traces.
- It writes a [Build Output API v3](https://vercel.com/docs/build-output-api/v3) directory at `apps/api/.vercel/output`: one Node function `api.func` (`nodejs22.x`, `maxDuration` 180, ADR-020) and one route that sends every path to it. Hono matches the original path, so `/v1/recipes` stays `/v1/recipes`.
- `api/index.ts` stays the entry. It now exports a Node `(req, res)` listener (`getRequestListener` from `@hono/node-server`), which is the contract Vercel's Node launcher has always called, instead of relying on the launcher detecting a fetch-style default export.
- `@mama/shared` keeps no build step. The rule in AGENTS.md holds.
- A unit test builds the output into a temp directory, loads the bundle in a plain Node process where no workspace package can be resolved, and expects `401` from `/v1/categories`. Leaving `@mama/shared` out of the bundle makes that test fail with the production error.

```mermaid
flowchart LR
  subgraph repo [repository]
    E[api/index.ts] --> A[apps/api/src]
    A --> S[packages/shared/src TS]
  end
  subgraph out [.vercel/output]
    C["config.json: every path -> /api"]
    F["functions/api.func: index.mjs + .vc-config.json"]
  end
  repo -->|"esbuild, build:vercel"| out
  out -->|deployed as is| V[Vercel]
```

**Also considered.**

- A build step for `@mama/shared` (`tsc` to `dist`, an export condition for Node). It breaks the AGENTS.md rule for a problem that is not Metro's, puts a stale-`dist` failure mode in front of every typecheck and test, and needs every relative import rewritten with a `.js` extension, because Node ESM does not resolve `./category`. The next workspace package would need the same.
- `includeFiles` in `vercel.json` to copy the TypeScript in. The file would arrive, but Node refuses to strip types under `node_modules`.
- Letting Vercel's framework detection keep building it, with only the bundle added. The function's shape, its time limit and its routes would still live in project settings nobody reviews.

**Update: where Vercel looks.** The first deploy of this change still crashed with the same error. The build log showed the bundle being written, and then Vercel compiling TypeScript itself; the runtime log showed `nodejs26.x`, not the bundle's `nodejs22.x`; and `vercel inspect` listed the Hono preset's 630 KB `index` function instead of the bundled `api`. Two settings in the Vercel project, not in this repository, caused it. The Root Directory is `apps/api`, so a `.vercel/output` at the repository root was never looked at. And with the Hono framework preset, Vercel builds the app itself even when `.vercel/output` is at the Root Directory. The output now goes to `apps/api/.vercel/output`, `vercel.json` moved next to it, and `"framework": null` selects the "Other" preset from the repository, without a dashboard change. The preview of that commit listed `λ api (1.95MB)`, no TypeScript step, and answered `/v1/categories` with the app's own `401 {"error":"unauthorized"}`.

**Consequences.** A deploy is now reproducible on a laptop: `pnpm --filter @mama/api build:vercel` writes exactly what Vercel serves, and `.vercel/` stays out of git. Vercel project settings no longer decide the build (framework preset, output directory and function settings are overridden by `.vercel/output`), and `vercel.json`'s `functions` key no longer applies; the time limit lives in `vercel-output.ts`. Stack traces point at the bundle's source map, not at files on disk. The bundle is about 3 MB, well under the function size limit; a dependency that loads files from its own directory at run time would not survive bundling, and would have to be marked external and shipped next to the bundle. The runtime is pinned to `nodejs22.x` here, matching CI and `engines`; moving Node is a change to that file.

## ADR-028 — Hosting settings are Terraform

**Status:** Accepted for review.

**Context.** MAM-1 survived its first fix because two settings of the Vercel project lived only in the dashboard: the Root Directory was `apps/api` and the framework preset was Hono. AGENTS.md said the opposite, and nothing in the repository could show who was right. MAM-5 was the same kind of gap: a model id missing from the production environment, found only when extraction failed. Roee wants every hosting setting written down, reviewed, and reproducible, so that a setting is never a memory and a move to another host starts from a complete list.

**Decision.**

- `infra/vercel/` describes the Vercel project `api` with the official `vercel/vercel` provider: Root Directory, no framework preset, Node version, the Git connection, and the environment variables this repository owns. The existing project is adopted with an `import` block, not recreated.
- The split with `apps/api/vercel.json` follows what changes with the code. The build command and `"framework": null` stay in `vercel.json`, next to the build script they run (ADR-027). Project-level settings that `vercel.json` cannot express are Terraform.
- Variables written here are model ids (`EXTRACTION_MODEL`, `SEARCH_AGENT_MODEL`), set as plain values and reviewed like code. The `SUPABASE_*`, `POSTGRES_*` and `NEXT_PUBLIC_SUPABASE_*` variables belong to the Supabase integration, which created them and rotates them; giving them a second owner would make Terraform and the integration overwrite each other. `AI_GATEWAY_API_KEY` is left unset on Vercel, where the AI SDK is expected to authenticate with the deployment's OIDC token; the first production extraction confirms it.
- So the configuration holds no secret. The Vercel token comes from `VERCEL_API_TOKEN` in the shell of the person who runs it.
- State is local and gitignored. One person runs Terraform, the secrets the state could hold are already on that machine in `.env.local`, and a lost state is recovered by the `import` blocks. When a second person or CI needs to apply, state moves to a remote backend with `terraform init -migrate-state`.
- Roee runs `apply`. An agent writes the code and may run `fmt`, `validate` and `plan`. CI runs `fmt -check` and `validate` with no token and no state.

```mermaid
flowchart LR
  PR["PR changes infra/vercel"] --> CI["CI: fmt, validate"]
  PR --> R["Roee: terraform plan, review"]
  R --> M["merge"]
  M --> A["Roee: terraform apply"]
  A --> V["Vercel project api"]
  I["Supabase integration"] -->|"SUPABASE_*, POSTGRES_*"| V
```

**Also considered.**

- HCP Terraform for state and runs. It gives encrypted remote state, locking, and a plan on every PR, at the cost of another account that holds tokens. With one operator, local state is enough, and the migration later is one command.
- A GitHub Action that runs `vercel env add` from repository secrets. It sets variables but sees no drift and does not cover project settings, which is what broke MAM-1.
- Leaving it in the dashboard with a checklist in the README. A checklist is what AGENTS.md already was.

**Consequences.** A dashboard change is drift: the next `plan` shows it and `apply` reverts it. Supabase settings (Auth providers, redirect URLs) are the next candidate for the same treatment, through the Supabase provider; the database schema stays in `supabase/migrations`. Google OAuth clients, Apple and Expo have no useful Terraform support and are documented by hand. A move to another host rewrites these resources for that provider; what carries over is the list of what the API needs.

---

## ADR-029 — Search answers stream as SSE events

**Status:** Accepted.

**Context.** A search takes several seconds: the agent calls one to three tools, then writes. The cook stares at "מאמא חושבת…" with no sign of progress. MAM-4 asked for a streamed answer.

**Decision.** `POST /v1/search/stream` takes the same auth and the same `searchRequestSchema` as `/v1/search`. Failures before the first byte are HTTP statuses: 401, 400 for a bad request, 503 when `SEARCH_AGENT_MODEL` is empty. After that, the response is `text/event-stream` with `Cache-Control: no-cache, no-transform`, and every event is one `data: <json>\n\n` frame, with no named events. Events are `searchEventSchema` in `packages/shared/src/search.ts`, a zod discriminated union on `type`:

- `status { tool, phase: "start" | "end" }`, where `tool` is one of the four tool names. The phone maps names to Hebrew labels.
- `text { delta }`, the model's words as it writes them.
- `result { result }`: `SearchResult` plus a required `outcome`.
- `error { message, retryable }`, with a Hebrew sentence.

A stream ends with exactly one terminal event, `result` or `error`. `result` is authoritative: the server runs `completeSentences` and the grounding scrub (ADR-024) before sending it, it replaces any streamed text, and only it carries cards (from `collectCards`). A new `status:start` clears a streamed preamble ("רגע, אני בודקת…"). A tool error ends in an `error` event, never a no-match `result`. The client's abort and the 45-second timeout are combined with `AbortSignal.any`; an abort reaches the model call, and nothing more is sent.

**Outcome.** Computed in code, not by the model: `found` = at least one card; `no-match` = a search tool ran and returned no cards, or a step or token cap ended the run with no finished answer; `no-tool` = the agent answered without calling a tool. The JSON `/v1/search` stays and returns `outcome` too, as `.optional()` in the schema, so older phones and servers keep working.

**Phone.** `askMamaStream` in `apps/mobile/lib/api/search-stream.ts` uses a named `import { fetch } from "expo/fetch"`, reads the body with `getReader` and `TextDecoder`, and parses frames with the shared `createSearchEventParser`. Tests inject `fetch`. There is no AI SDK on the phone. Wiring it into the chat screen is a follow-up; until then the chat uses the JSON route.

**Hosting.** `api/index.ts` wraps the Hono app with `@hono/node-server`'s `getRequestListener`, which writes a `ReadableStream` body to the Node response chunk by chunk, and `.vc-config.json` sets `supportsResponseStreaming: true` (ADR-027). A test serves the route through the same wrapper on a real socket and gets the first frame before the run finishes. It was not checked on a Vercel deployment. Streaming is its own PR so it can be reverted alone if hosting buffers.

**Rejected.**

- WebSocket. A second protocol, a connection to keep alive, and nothing to send from the phone mid-answer.
- An `EventSource` polyfill. `EventSource` is GET-only with no auth header, and the question and history are a POST body.
- The AI SDK's UI message stream and `useChat`. It would put the AI SDK on the phone and a second chat state next to the thread the app already keeps, and its parts carry tool inputs and outputs the phone must not render.
- Streaming cards as tools return. A card would show before the answer that explains it, and the scrubbed result would have to retract them.

---

## Index

| ID | Decision |
| --- | --- |
| 001 | Israel launch, Hebrew first, RTL forced |
| 002 | Expo mobile app on the latest stable SDK |
| 003 | react-native-reusables and NativeWind |
| 004 | Supabase is Postgres + Auth + Storage only, with an exit |
| 005 | Sign in with Apple and Google (superseded for the first ship by 012) |
| 006 | Extraction is an async server job; the model is chosen by an eval |
| 007 | pnpm monorepo; `apps/api` later, on Vercel |
| 008 | MVP scope |
| 009 | Secrets in the environment; the client never calls a model |
| 010 | Categories are user-owned; the six names are a signup seed, not a system list |
| 011 | Cook mode is deferred; the large-type design is parked on #6 |
| 012 | Google sign-in; the hashed nonce goes on the OAuth request; Apple is a second provider (ADR-022) |
| 013 | Profile row from an auth trigger; users may update only display_name; starter categories from the API |
| 014 | The API queries Postgres with the user JWT; the service role deletes the auth user and writes extraction jobs |
| 015 | Recipe photos are a private bucket at `users/{uid}/...`; the API mints signed URLs |
| 016 | Extraction is a server job through AI Gateway; the draft must pass the shared zod schema |
| 017 | Recipe writes go through `save_recipe` in one transaction |
| 018 | Local development uses email sign-in; the dev button only appears for a local or private LAN URL in a dev build; phone mode does not edit `.env.local` |
| 019 | Recipe images are JPEG up to 5 MiB; extraction jobs are written only by the service role |
| 020 | Model call aborts at 90 seconds; a dead function still fails on read after 3 minutes; 10 jobs per hour per user |
| 022 | Sign in with Apple on iOS only, hidden until `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED=true` |
| 023 | Design system v2: calm palette, category colors, Playpen headlines over IBM Plex Sans Hebrew; tokens in `design-tokens.ts`, mirrored and tested in `global.css` |
| 024 | Search agent on the server: AI SDK `ToolLoopAgent` through AI Gateway on `SEARCH_AGENT_MODEL`; tools search saved recipes by ingredients and the web; cards come from tool results |
| 025 | One Mama on screen: `MamaStage` in the root layout; screens declare `dock` or `hidden` with `useMamaScene`; a 64pt dock at the end corner opens a chat bubble that shares mamaAI's thread; a `MamaSlot` makes her fly in as the screen's hero; screens send events and a director picks her reaction |
| 026 | An extraction job reads one photo or one page; `link` recipes keep `source_url`; URL shape is checked in `packages/shared`, fetch permission later in `apps/api` |
| 027 | The API ships to Vercel as one esbuild bundle in `apps/api/.vercel/output`, built by `apps/api/vercel.json` with the framework preset off; `@mama/shared` stays source |
| 028 | Hosting settings are Terraform in `infra/vercel`; state is local; Roee applies; integration-owned variables stay with the integration |
| 029 | Search answers stream as SSE: `POST /v1/search/stream`, `data:` frames of `searchEventSchema` (status, text, result, error), one terminal event; `result` is authoritative; outcome found / no-match / no-tool is computed in code |
