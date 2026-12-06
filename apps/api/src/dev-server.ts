import { serve } from "@hono/node-server";

import { createProductionApp } from "./production";

const port = Number(process.env.PORT ?? 3001);

serve({ fetch: createProductionApp().fetch, port }, (info) => {
  console.log(`api http://127.0.0.1:${info.port}`);
});
