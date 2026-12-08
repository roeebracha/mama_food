import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";

import { isLocalOrigin } from "./dev-cors";
import { createProductionApp } from "./production";

const port = Number(process.env.PORT ?? 3001);
// Local only. 0.0.0.0 lets a phone on the same Wi-Fi open the API.
// Production is the Vercel function, not this file.
const hostname = process.env.HOST ?? "0.0.0.0";

// CORS runs before the app, so a browser preflight is answered before auth.
const app = new Hono();
app.use(
  "*",
  cors({
    origin: (origin) => (isLocalOrigin(origin) ? origin : null),
    allowHeaders: ["authorization", "content-type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);
app.route("/", createProductionApp());

serve({ fetch: app.fetch, hostname, port }, (info) => {
  console.log(`api http://${info.address}:${info.port}`);
});
