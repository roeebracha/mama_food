import { getRequestListener } from "@hono/node-server";

import { createProductionApp } from "../apps/api/src/production";

// The Vercel function's entry. It is not deployed as is: `pnpm --filter
// @mama/api build:vercel` bundles it, with every workspace package inlined,
// into .vercel/output (ADR-027). Vercel's Node launcher calls the default
// export as (req, res), so the Hono app is wrapped as a Node request listener.
export default getRequestListener(createProductionApp().fetch);
