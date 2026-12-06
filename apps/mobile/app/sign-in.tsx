import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Text } from "@/components/ui/text";
import { supabasePublicConfig } from "@/lib/auth/client";
import { isDevLoginEnabled } from "@/lib/auth/dev-login";
import { googleAuthConfigured } from "@/lib/auth/google";
import { reportSignInFailure } from "@/lib/auth/sign-in-failure";
import { useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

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
    <View className="bg-background flex-1">
      <SafeAreaView style={{ flex: 1 }}>
        <View className="flex-1 justify-center gap-10 px-6">
          <View className="items-center gap-4">
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="bg-primary h-20 w-20 items-center justify-center rounded-3xl"
            >
              <Text className="text-primary-foreground font-heebo-bold text-4xl">מ</Text>
            </View>
            <View className="gap-2">
              <Text accessibilityRole="header" variant="h1">
                מאמא
              </Text>
              <Text className="text-muted-foreground text-center">
                המתכונים של הבית, במקום אחד. כרגע נכנסים עם חשבון גוגל.
              </Text>
            </View>
          </View>
          <View className="gap-3">
            {ready ? (
              <Button
                accessibilityLabel="התחברות עם גוגל"
                accessibilityState={{ disabled: busy, busy }}
                disabled={busy}
                onPress={() => {
                  setBusy(true);
                  setError(null);
                  void signIn()
                    .catch((signInError: unknown) => {
                      setError(reportSignInFailure(signInError));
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
                accessibilityLabel="כניסת פיתוח"
                accessibilityState={{ disabled: busy, busy }}
                disabled={busy}
                onPress={() => {
                  setBusy(true);
                  setError(null);
                  void signInDev()
                    .catch((signInError: unknown) => {
                      setError(reportSignInFailure(signInError));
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
              <Notice>חסרים משתני סביבה: כתובת Supabase, מפתח anon, ומזהה לקוח של גוגל.</Notice>
            ) : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
