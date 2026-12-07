export type AuthAutoRefresh = {
  startAutoRefresh(): void;
  stopAutoRefresh(): void;
};

export type AppStateSource = {
  addEventListener(type: "change", listener: (state: string) => void): { remove(): void };
};

/**
 * Supabase's refresh timer does not run while the phone is suspended. Start it
 * again when the app is foregrounded, and stop it in the background so a
 * failed refresh does not clear the session while the cook is away.
 */
export function bindAuthAutoRefresh(source: AppStateSource, auth: AuthAutoRefresh): () => void {
  const subscription = source.addEventListener("change", (state) => {
    if (state === "active") {
      auth.startAutoRefresh();
      return;
    }
    auth.stopAutoRefresh();
  });
  auth.startAutoRefresh();
  return () => {
    subscription.remove();
    auth.stopAutoRefresh();
  };
}
