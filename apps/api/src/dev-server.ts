import { serve } from "@hono/node-server";

import { createProductionApp } from "./production";

const port = Number(process.env.PORT ?? 3001);
// Local only. 0.0.0.0 lets a phone on the same Wi-Fi open the API.
// Production is the Vercel function, not this file.
const hostname = process.env.HOST ?? "0.0.0.0";

serve({ fetch: createProductionApp().fetch, hostname, port }, (info) => {
  console.log(`api listening on ${info.address}:${info.port}`);
});
