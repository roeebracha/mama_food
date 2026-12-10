import "@/global.css";

import { enforceRtl } from "@/lib/rtl";

enforceRtl();

import { AuthProvider, useAuth } from "@/components/auth-provider";
import { LibraryProvider } from "@/components/library-provider";
import { MamaChatProvider } from "@/components/mama-chat-provider";
import { MamaProvider } from "@/components/mama-provider";
import { MamaStage } from "@/components/mama-stage";
import { fonts } from "@/lib/design-tokens";
import { NAV_THEME } from "@/lib/theme";
import { PortalHost } from "@rn-primitives/portal";
import { IBMPlexSansHebrew_400Regular } from "@expo-google-fonts/ibm-plex-sans-hebrew/400Regular";
import { IBMPlexSansHebrew_500Medium } from "@expo-google-fonts/ibm-plex-sans-hebrew/500Medium";
import { IBMPlexSansHebrew_600SemiBold } from "@expo-google-fonts/ibm-plex-sans-hebrew/600SemiBold";
import { IBMPlexSansHebrew_700Bold } from "@expo-google-fonts/ibm-plex-sans-hebrew/700Bold";
import { PlaypenSansHebrew_600SemiBold } from "@expo-google-fonts/playpen-sans-hebrew/600SemiBold";
import { PlaypenSansHebrew_700Bold } from "@expo-google-fonts/playpen-sans-hebrew/700Bold";
import { PlaypenSansHebrew_800ExtraBold } from "@expo-google-fonts/playpen-sans-hebrew/800ExtraBold";
import { useFonts } from "expo-font";
import { Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect } from "react";
import { Platform } from "react-native";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    IBMPlexSansHebrew_400Regular,
    IBMPlexSansHebrew_500Medium,
    IBMPlexSansHebrew_600SemiBold,
    IBMPlexSansHebrew_700Bold,
    PlaypenSansHebrew_600SemiBold,
    PlaypenSansHebrew_700Bold,
    PlaypenSansHebrew_800ExtraBold,
  });

  useEffect(() => {
    if (error) {
      throw error;
    }
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootNavigator />;
}

function AuthenticatedStack() {
  const { status } = useAuth();
  if (status === "loading") {
    return null;
  }
  const signedIn = status === "signedIn";
  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { fontFamily: fonts.sansSemibold, fontSize: 20 },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="recipe/[id]" options={{ title: "מתכון" }} />
        <Stack.Screen name="cook/[id]" options={{ title: "מצב בישול" }} />
        <Stack.Screen name="add/index" options={{ title: "מתכון חדש" }} />
        <Stack.Screen name="add/preview" options={{ title: "התמונה" }} />
        <Stack.Screen name="add/link" options={{ title: "קישור למתכון" }} />
        <Stack.Screen name="add/processing" options={{ title: "מפענחים" }} />
        <Stack.Screen name="add/review" options={{ title: "בדיקה ועריכה" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

function RootNavigator() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === "dark" ? "dark" : "light";

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  return (
    <ThemeProvider value={NAV_THEME[scheme]}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <AuthProvider>
        <LibraryProvider>
          <MamaProvider>
            <MamaChatProvider>
              <AuthenticatedStack />
              <MamaStage />
            </MamaChatProvider>
          </MamaProvider>
        </LibraryProvider>
      </AuthProvider>
      <PortalHost />
    </ThemeProvider>
  );
}
