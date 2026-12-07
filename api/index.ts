import { handle } from "hono/vercel";

import { createProductionApp } from "../apps/api/src/production";

// Above the 90s model abort, within the 3-minute stuck window, and at or below
// the 300s platform cap. The function can download the image, wait out the
// abort, and write the failed job before the platform kills it.
export const maxDuration = 180;

export default handle(createProductionApp());
