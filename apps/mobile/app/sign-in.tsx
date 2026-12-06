import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { googleAuthConfigured } from "@/lib/auth/google";
import { supabasePublicConfig } from "@/lib/auth/client";
import { useState } from "react";
import { View } from "react-native";

export default function SignInScreen() {
  const { status, signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = status !== "unconfigured" && supabasePublicConfig() && googleAuthConfigured();

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
      <Text className="font-heebo-bold text-3xl">מאמא</Text>
      <Text className="text-muted-foreground text-center">
        מתכונים במקום אחד. ההתחברות כרגע עם גוגל.
      </Text>
      {ready ? (
        <Button
          disabled={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            void signIn()
              .catch((error: unknown) => {
                const code = error instanceof Error ? error.message : "";
                setError(
                  code === "nonce-missing"
                    ? "גוגל לא החזיר nonce. אי אפשר להתחבר בלי הבדיקה הזו."
                    : "לא הצלחנו להתחבר. נסו שוב.",
                );
              })
              .finally(() => setBusy(false));
          }}
          size="lg"
        >
          <Text>התחברות עם גוגל</Text>
        </Button>
      ) : (
        <Text className="text-center">
          חסרים משתני סביבה: כתובת Supabase, מפתח anon, ומזהה לקוח של גוגל.
        </Text>
      )}
      {error ? <Text className="text-destructive text-center">{error}</Text> : null}
    </View>
  );
}
