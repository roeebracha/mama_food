import type { SearchRequest } from "@mama/shared";
import { createClient } from "@supabase/supabase-js";
import { waitUntil } from "@vercel/functions";

import { createApp } from "./app";
import { callGatewayModel } from "./extraction/gateway";
import { runScheduledExtraction } from "./extraction/worker";
import { runSearchAgent, streamSearchAgent } from "./search/agent";
import { createServiceRoleDeleter, createSupabaseStore, readRecipeImage } from "./supabase-store";
import type { Caller } from "./store";

async function verify(header: string | undefined): Promise<Caller | null> {
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!token || !url || !anonKey) {
    return null;
  }
  const auth = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) {
    return null;
  }
  return { userId: data.user.id, jwt: token };
}

// On Vercel, waitUntil extends the invocation until the worker finishes.
// Off Vercel there is no request context, so waitUntil returns without holding
// the promise. The local server stays up, and this reference is what lets the
// job leave `queued`.
export function retainBackgroundWork(
  task: Promise<unknown>,
  keep: (promise: Promise<unknown>) => void = waitUntil,
): void {
  try {
    keep(task);
  } catch {
    // No Vercel request context.
  }
  void task;
}

export function createProductionApp() {
  const store = createSupabaseStore(createServiceRoleDeleter());
  const searchModel = process.env.SEARCH_AGENT_MODEL?.trim();
  return createApp(store, verify, {
    ...(searchModel
      ? {
          search: (caller: Caller, request: SearchRequest) =>
            runSearchAgent(store, caller, request, { modelId: searchModel }),
          searchStream: (caller: Caller, request: SearchRequest, signal: AbortSignal) =>
            streamSearchAgent(store, caller, request, { modelId: searchModel, signal }),
        }
      : {}),
    schedule(caller, job) {
      const task = runScheduledExtraction({
        store,
        caller,
        job,
        readImage: readRecipeImage,
        modelId: process.env.EXTRACTION_MODEL,
        callModel: callGatewayModel,
      });
      retainBackgroundWork(task);
    },
  });
}
