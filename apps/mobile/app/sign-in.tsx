import { useAuth } from "@/components/auth-provider";
import { useMamaReact } from "@/components/mama-provider";
import { Button } from "@/components/ui/button";
import { Wash } from "@/components/wash";
import { Text } from "@/components/ui/text";
import { appleAuthConfigured } from "@/lib/auth/apple";
import { supabasePublicConfig } from "@/lib/auth/client";
import { isDevLoginEnabled } from "@/lib/auth/dev-login";
import { googleAuthConfigured } from "@/lib/auth/google";
import {
  clearSignedOutReason,
  missingSignInConfigMessage,
  peekSignedOutReason,
  reportSignInFailure,
  SESSION_EXPIRED_MESSAGE,
} from "@/lib/auth/sign-in-failure";
import lockupDark from "@/assets/images/mama-logo-login-dark.png";
import lockupLight from "@/assets/images/mama-logo-login.png";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Image, Platform, ScrollView, View } from "react-native";

// The login lockup is 560×640; at 220pt wide it is 251pt tall (design/README.md: 200–260pt).
const LOCKUP_SIZE = { width: 220, height: 251 } as const;

export default function SignInScreen() {
  const { status, signIn, signInApple, signInDev } = useAuth();
  const { colorScheme } = useColorScheme();
  // Mama waves from the dock once the cook is in; a session restored at launch gets no wave.
  const react = useMamaReact();
  const welcome = () => react({ type: "signed.in" });
  const [error, setError] = useState<string | null>(() =>
    peekSignedOutReason() === "expired" ? SESSION_EXPIRED_MESSAGE : null,
  );
  const [busy, setBusy] = useState(false);
  const supabaseReady = status !== "unconfigured" && Boolean(supabasePublicConfig());
  const googleReady = googleAuthConfigured();
  const appleReady = appleAuthConfigured();
  const ready = supabaseReady && (googleReady || appleReady);

  function beginAttempt(): void {
    clearSignedOutReason();
    setBusy(true);
    setError(null);
  }
  const devLogin = isDevLoginEnabled({
    dev: __DEV__,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  });

  return (
    <View className="bg-background flex-1">
      <Wash />
      <ScrollView contentContainerClassName="flex-grow gap-8 px-5 pb-10 pt-16">
        <View className="items-center gap-6">
          <Image
            accessibilityLabel="מאמא"
            accessibilityRole="image"
            resizeMode="contain"
            source={colorScheme === "dark" ? lockupDark : lockupLight}
            style={LOCKUP_SIZE}
          />
          <View className="gap-3">
            <Text className="text-center" variant="display">
              {/* Styled, not a variant: a variant makes it a second heading (<h1> inside <h1> on web). */}
              כל המתכונים של <Text className="text-brand font-display text-display">הבית</Text>, במקום אחד
            </Text>
            <Text className="text-muted-foreground text-center">
              מצלמים פתק או צילום מסך, ומאמא הופכת אותו למתכון מסודר.
            </Text>
          </View>
        </View>
        <View className="flex-1" />
        <View className="gap-3">
          {appleReady && supabaseReady ? (
            <Button
              className="w-full"
              disabled={busy}
              onPress={() => {
                beginAttempt();
                void signInApple()
                  .then(welcome)
                  .catch((error: unknown) => {
                    const message = reportSignInFailure(error, "apple");
                    if (message) {
                      setError(message);
                    }
                  })
                  .finally(() => setBusy(false));
              }}
              size="lg"
            >
              <Text>המשך עם Apple</Text>
            </Button>
          ) : null}
          {googleReady && supabaseReady ? (
            <Button
              className="w-full"
              disabled={busy}
              onPress={() => {
                beginAttempt();
                void signIn()
                  .then(welcome)
                  .catch((error: unknown) => {
                    const message = reportSignInFailure(error, "google");
                    if (message) {
                      setError(message);
                    }
                  })
                  .finally(() => setBusy(false));
              }}
              size="lg"
            >
              <Text>המשך עם Google</Text>
            </Button>
          ) : null}
          {devLogin ? (
            <Button
              className="w-full"
              disabled={busy}
              onPress={() => {
                beginAttempt();
                void signInDev()
                  .then(welcome)
                  .catch((error: unknown) => {
                    const message = reportSignInFailure(error, "dev");
                    if (message) {
                      setError(message);
                    }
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
              {missingSignInConfigMessage({
                supabase: supabaseReady,
                google: googleReady,
                platform: Platform.OS,
              })}
            </Text>
          ) : null}
          {error ? <Text className="text-destructive text-center">{error}</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}
