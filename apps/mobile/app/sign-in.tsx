import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { isDevLoginEnabled } from "@/lib/auth/dev-login";
import { googleAuthConfigured } from "@/lib/auth/google";
import { reportSignInFailure } from "@/lib/auth/sign-in-failure";
import { supabasePublicConfig } from "@/lib/auth/client";
import { useState } from "react";
import { View } from "react-native";

export default function SignInScreen() {
  const { status, signIn, signInDev } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = status !== "unconfigured" && supabasePublicConfig() && googleAuthConfigured();
  const devLogin = isDevLoginEnabled({
    dev: __DEV__,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  });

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
                setError(reportSignInFailure(error));
              })
              .finally(() => setBusy(false));
          }}
          size="lg"
        >
          <Text>התחברות עם גוגל</Text>
        </Button>
      ) : null}
      {devLogin ? (
        <Button
          disabled={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            void signInDev()
              .catch((error: unknown) => {
                setError(reportSignInFailure(error));
              })
              .finally(() => setBusy(false));
          }}
          size="lg"
          variant="secondary"
        >
          <Text>כניסת פיתוח</Text>
        </Button>
      ) : null}
      {!ready && !devLogin ? (
        <Text className="text-center">
          חסרים משתני סביבה: כתובת Supabase, מפתח anon, ומזהה לקוח של גוגל.
        </Text>
      ) : null}
      {error ? <Text className="text-destructive text-center">{error}</Text> : null}
    </View>
  );
}
