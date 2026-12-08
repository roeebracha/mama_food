import appIcon from "@/assets/images/mama-app-icon.png";
import { useAuth } from "@/components/auth-provider";
import { Mama } from "@/components/mama";
import { useMamaStage } from "@/components/mama-provider";
import { mamaAiHref } from "@/lib/mama-chat";
import { dockBottom, dockPortrait, MAMA_DOCK_EDGE, MAMA_DOCK_SIZE, showDock } from "@/lib/mama-stage";
import { useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const portrait = dockPortrait(MAMA_DOCK_SIZE);

/**
 * The one Mama that stays on screen (ADR-025). She sits in a round dock at the end
 * corner (the left, in RTL) and opens mamaAI when tapped. The focused screen's scene
 * decides whether she shows; a screen with its own Mama hides her.
 */
export function MamaStage() {
  const { status } = useAuth();
  const { scene, tabBarHeight } = useMamaStage();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const router = useRouter();

  if (!showDock({ scene, signedIn: status === "signedIn", keyboardVisible })) {
    return null;
  }

  const bottom = dockBottom({
    scene,
    inTabs: segments[0] === "(tabs)",
    tabBarHeight,
    safeBottom: insets.bottom,
  });

  return (
    // A full-width row aligned to flex-end: the end edge (the left, in RTL) on native and
    // web alike. An absolute `end` is read as `right` by react-native-web.
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      pointerEvents="box-none"
      style={{ position: "absolute", bottom, left: 0, right: 0, alignItems: "flex-end", paddingHorizontal: MAMA_DOCK_EDGE }}
    >
      <Pressable
        accessibilityHint="פותח שיחה עם ממה"
        accessibilityLabel="לשאול את ממה"
        accessibilityRole="button"
        className="bg-card border-border overflow-hidden rounded-full border shadow-md shadow-black/10 active:opacity-90"
        onPress={() => router.push(mamaAiHref())}
        style={{ width: MAMA_DOCK_SIZE, height: MAMA_DOCK_SIZE }}
      >
        {Platform.OS === "web" ? (
          // Mama is not drawn on web (components/mama.web.tsx); the app icon stands in.
          <Image accessibilityIgnoresInvertColors source={appIcon} style={{ width: MAMA_DOCK_SIZE, height: MAMA_DOCK_SIZE }} />
        ) : (
          <Mama
            pose="idle"
            size={portrait.size}
            style={{ position: "absolute", top: portrait.y, left: portrait.x }}
          />
        )}
      </Pressable>
    </Animated.View>
  );
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => setVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}
