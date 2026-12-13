# API

The HTTP API in `apps/api` (Hono). Locally it listens on port 3001 (`PORT` in `apps/api/.env.local`). Every `/v1/*` route needs the signed-in user's Supabase access token as `Authorization: Bearer <token>`; without a valid token it answers `401 { "error": "unauthorized" }`. Queries run as that user, so row-level security applies.

The phone is the only client. Request and response bodies are the zod schemas in `packages/shared`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/v1/bootstrap` | Create the starter categories for a new cook |
| GET | `/v1/categories` | List categories |
| POST | `/v1/categories` | Create a category |
| PATCH | `/v1/categories/:id` | Rename a category |
| DELETE | `/v1/categories/:id` | Delete a category (rejected while recipes use it) |
| GET | `/v1/recipes` | List recipes |
| GET | `/v1/recipes/:id` | Read one recipe |
| POST | `/v1/recipes` | Save a new recipe |
| PATCH | `/v1/recipes/:id` | Update a recipe |
| DELETE | `/v1/recipes/:id` | Delete a recipe |
| POST | `/v1/uploads` | Get a signed upload for one recipe photo |
| GET | `/v1/images` | Get a signed read URL for a stored photo |
| POST | `/v1/extraction-jobs` | Start an extraction from one photo or one link |
| GET | `/v1/extraction-jobs/:id` | Read an extraction job and its draft |
| POST | `/v1/search` | Ask Mama's search agent (the mamaAI chat) |
| DELETE | `/v1/account` | Delete the signed-in account |

## POST /v1/search

Runs the search agent on `SEARCH_AGENT_MODEL` through AI Gateway (ADR-024). If `SEARCH_AGENT_MODEL` is empty, the route answers `503 { "error": "search-unavailable" }`.

### Request

```json
{
  "query": "ובלי בצל?",
  "history": [
    { "role": "cook", "text": "יש לי ביצים, עגבניות ובצל" },
    { "role": "mama", "text": "אפשר להכין שקשוקה. יש לכם את כל המצרכים." }
  ]
}
```

- `query`: the cook's question, 1 to 500 characters after trimming.
- `history`: the earlier turns of the thread, oldest first. Optional, defaults to `[]`, so a client that sends only `query` still works.
  - Each turn is `{ "role": "cook" | "mama", "text": "..." }`, with `text` 1 to 500 characters.
  - At most 6 turns, and at most 2,000 characters in total across all turns.
  - The turns must alternate, starting with `cook` and ending with `mama` (an even number of turns); otherwise the route answers 400 `{ "error": "invalid-query" }` (added by #73).
  - Over any limit is rejected with 400; the server does not trim. The phone trims first (`chatHistory` in `apps/mobile/lib/mama-chat.ts`): it sends only answered question/answer pairs, cuts a long turn at a word with "…", and drops the oldest pairs whole.
  - The server keeps no history. The phone sends it with every question.

### Response

`200 { "result": { "answer", "savedRecipes", "webRecipes" } }`:

- `answer`: a short Hebrew answer, two to four sentences.
- `savedRecipes`: cards for the cook's own recipes that a tool returned, each `{ recipeId, title, matchedIngredients, missingIngredients }`. A recipe found by name or read by the agent has both ingredient lists empty; the app then shows "מהמתכונים ששמרתם" under the card.
- `webRecipes`: cards for web pages a tool returned, each `{ title, url, snippet }`.

The cards come from tool results, never from the model's text.

### Errors

| Status | Body | When |
| --- | --- | --- |
| 400 | `{ "error": "invalid-query" }` | The body is not JSON, `query` is missing or too long, or `history` breaks a limit or does not alternate `cook`/`mama` from `cook` to `mama` |
| 401 | `{ "error": "unauthorized" }` | Missing or invalid token |
| 502 | `{ "error": "החיפוש לא הצליח הפעם. נסו שוב." }` | The agent or the model failed |
| 503 | `{ "error": "search-unavailable" }` | `SEARCH_AGENT_MODEL` is not set |

### curl

```sh
curl -s -X POST http://127.0.0.1:3001/v1/search \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query":"ובלי בצל?","history":[{"role":"cook","text":"יש לי ביצים, עגבניות ובצל"},{"role":"mama","text":"אפשר להכין שקשוקה."}]}'
```
