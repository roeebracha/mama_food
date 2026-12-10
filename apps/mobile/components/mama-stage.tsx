import appIcon from "@/assets/images/mama-app-icon.png";
import { useAuth } from "@/components/auth-provider";
import { Mama } from "@/components/mama";
import { MamaBubble } from "@/components/mama-bubble";
import { useMamaChat } from "@/components/mama-chat-provider";
import { useMamaStage } from "@/components/mama-provider";
import { Text } from "@/components/ui/text";
import { colors } from "@/lib/design-tokens";
import { REACTION_TTL_MS, reactionExpired } from "@/lib/mama-director";
import { mamaAiHref } from "@/lib/mama-chat";
import type { MamaPose } from "@/lib/mama-poses";
import { chatState, mamaLook } from "@/lib/mama-state-machine";
import {
  artTransform,
  boxOffset,
  bubbleLayout,
  dockBottom,
  dockRect,
  heroRect,
  MAMA_ART_SIZE,
  MAMA_FLIGHT_MS,
  stageMode,
  type MamaRect,
  type StageMode,
} from "@/lib/mama-stage";
import { useRouter, useSegments } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Frame = {
  width: number;
  height: number;
  origin: { x: number; y: number };
};
type Target =
  { mode: "off" } | { mode: "dock" | "hero"; rect: MamaRect; pose: MamaPose };

const FLIGHT = { duration: MAMA_FLIGHT_MS, easing: Easing.out(Easing.cubic) };
const FADE_MS = 160;
/** A reaction that plays once ends on its own; this only guards against a lost finish event. */
const REACTION_MAX_MS = 4000;
/** With Reduce Motion the reaction is a still frame, held this long. */
const REACTION_STILL_MS = 1800;
/** Space between the dock and what Mama says. */
const LINE_GAP = 8;

/**
 * The one Mama on screen (ADR-025). She rests in a round dock at the end corner (the
 * left, in RTL); tapped, she opens a chat bubble above her, which can continue in mamaAI. When a screen renders a `MamaSlot`, the
 * same instance flies there and grows into the screen's protagonist, then flies back.
 * She is never unmounted while the cook is signed in, so her animation never restarts
 * because of navigation.
 */
export function MamaStage() {
  const { status } = useAuth();
  if (status !== "signedIn") {
    return null;
  }
  return <Stage />;
}

function Stage() {
  const { scene, tabBarHeight, reaction, finishReaction } = useMamaStage();
  const [lineWidth, setLineWidth] = useState(0);
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const keyboardVisible = keyboardHeight > 0;
  const { thinking, messages } = useMamaChat();
  const { colorScheme } = useColorScheme();
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const stageRef = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<Frame | null>(null);

  const mode = stageMode({
    scene,
    signedIn: true,
    keyboardVisible,
    bubbleOpen,
  });
  const waiting = useHeroDelay(scene, mode);
  const shownMode: StageMode =
    mode === "hero" && waiting ? (keyboardVisible ? "off" : "dock") : mode;
  const bottom = dockBottom({
    scene,
    inTabs: segments[0] === "(tabs)",
    tabBarHeight,
    safeBottom: insets.bottom,
    keyboardHeight: bubbleOpen ? keyboardHeight : 0,
  });

  const target = useMemo<Target>(() => {
    if (!frame || shownMode === "off") {
      return { mode: "off" };
    }
    if (shownMode === "hero" && scene.placement === "hero") {
      return {
        mode: "hero",
        rect: heroRect(scene, frame.origin),
        pose: scene.pose,
      };
    }
    return { mode: "dock", rect: dockRect(frame, bottom), pose: mamaLook("idle").pose };
  }, [frame, shownMode, scene, bottom]);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const size = useSharedValue(0);
  const hero = useSharedValue(0);
  const opacity = useSharedValue(0);
  const shown = useRef<StageMode>("off");

  useEffect(() => {
    const wasShown = shown.current !== "off";
    shown.current = target.mode;
    if (target.mode === "off") {
      opacity.set(withTiming(0, { duration: FADE_MS }));
      return;
    }
    const { rect } = target;
    const heroValue = target.mode === "hero" ? 1 : 0;
    if (wasShown && !reduceMotion) {
      // Fly: one Mama moves and grows (or shrinks) between dock and hero.
      x.set(withTiming(rect.x, FLIGHT));
      y.set(withTiming(rect.y, FLIGHT));
      size.set(withTiming(rect.size, FLIGHT));
      hero.set(withTiming(heroValue, FLIGHT));
      opacity.set(withTiming(1, { duration: FADE_MS }));
      return;
    }
    const place = () => {
      "worklet";
      x.set(rect.x);
      y.set(rect.y);
      size.set(rect.size);
      hero.set(heroValue);
      opacity.set(withTiming(1, { duration: FADE_MS }));
    };
    if (wasShown) {
      // Reduce Motion: fade out, move, fade in. No flight.
      opacity.set(
        withTiming(0, { duration: FADE_MS }, (finished) => finished && place()),
      );
    } else {
      place();
    }
  }, [target, reduceMotion, x, y, size, hero, opacity]);

  const width = frame?.width ?? 0;
  const height = frame?.height ?? 0;
  const boxStyle = useAnimatedStyle(() => {
    const offset = boxOffset(
      { x: x.get(), y: y.get(), size: size.get() },
      { width, height },
    );
    const docked = 1 - hero.get();
    return {
      width: size.get(),
      height: size.get(),
      opacity: opacity.get(),
      transform: [{ translateX: offset.x }, { translateY: offset.y }],
      shadowOpacity: 0.12 * docked,
      elevation: 4 * docked,
    };
  });
  const clipStyle = useAnimatedStyle(() => ({
    borderRadius: ((1 - hero.get()) * size.get()) / 2,
    borderWidth: 1 - hero.get(),
  }));
  const discStyle = useAnimatedStyle(() => ({ opacity: 1 - hero.get() }));
  const artStyle = useAnimatedStyle(() => {
    const art = artTransform(hero.get(), size.get());
    return { transform: [{ translateY: art.y }, { scale: art.scale }] };
  });

  const docked = target.mode === "dock";
  const chatting = docked && bubbleOpen;
  // Reactions play only in the dock, and not over the chat. A hero or a hidden screen keeps its own pose.
  const playing = docked && !bubbleOpen ? reaction : null;
  const lastMessage = messages.at(-1);
  const pose: MamaPose = chatting
    ? mamaLook(
        chatState({
          thinking,
          lastFailed: lastMessage?.role === "mama" && lastMessage.status === "failed",
        }),
      ).pose
    : playing
      ? playing.pose
      : target.mode === "off"
        ? mamaLook("idle").pose
        : target.pose;

  const closeBubble = () => {
    Keyboard.dismiss();
    setBubbleOpen(false);
  };

  // The bubble belongs to the dock: when Mama leaves it (a hero, a hidden screen), it closes.
  // Adjusted while rendering, as React recommends for state that follows a prop.
  const leftDock = scene.placement !== "dock";
  const [wasLeftDock, setWasLeftDock] = useState(leftDock);
  if (leftDock !== wasLeftDock) {
    setWasLeftDock(leftDock);
    if (leftDock) {
      setBubbleOpen(false);
    }
  }

  // Android's back button closes the bubble before it leaves the screen.
  useEffect(() => {
    if (!bubbleOpen || Platform.OS === "web") {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Keyboard.dismiss();
      setBubbleOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [bubbleOpen]);

  useEffect(() => {
    if (!reaction) {
      return;
    }
    if (docked && reactionExpired(reaction, Date.now())) {
      finishReaction(reaction.id);
      return;
    }
    const wait = docked
      ? reduceMotion
        ? REACTION_STILL_MS
        : REACTION_MAX_MS
      : REACTION_TTL_MS;
    const timer = setTimeout(() => finishReaction(reaction.id), wait);
    return () => clearTimeout(timer);
  }, [reaction, docked, reduceMotion, finishReaction]);

  const playingLine = playing?.line;
  useEffect(() => {
    if (playingLine) {
      AccessibilityInfo.announceForAccessibility(playingLine);
    }
  }, [playingLine]);

  // What Mama says sits beside the dock, toward the middle of the screen, moved like the box.
  const lineOffset =
    playing && target.mode === "dock" && frame
      ? {
          x:
            target.rect.x +
            target.rect.size +
            LINE_GAP +
            lineWidth / 2 -
            frame.width / 2,
          y: target.rect.y + target.rect.size / 2 - frame.height / 2,
        }
      : null;

  return (
    <View
      ref={stageRef}
      importantForAccessibility={docked ? "auto" : "no-hide-descendants"}
      onLayout={() =>
        stageRef.current?.measureInWindow((originX, originY, w, h) =>
          setFrame({ width: w, height: h, origin: { x: originX, y: originY } }),
        )
      }
      pointerEvents="box-none"
      style={styles.stage}
    >
      {chatting ? (
        <Animated.View
          entering={FadeIn.duration(FADE_MS)}
          exiting={FadeOut.duration(FADE_MS)}
          style={styles.cover}
        >
          <Pressable
            accessibilityLabel="סגירת השיחה"
            accessibilityRole="button"
            onPress={closeBubble}
            style={[
              styles.cover,
              {
                backgroundColor:
                  colors[colorScheme === "dark" ? "dark" : "light"].scrim,
              },
            ]}
          />
        </Animated.View>
      ) : null}
      <Animated.View
        pointerEvents={docked ? "auto" : "none"}
        style={[styles.box, boxStyle]}
      >
        <Animated.View
          className="border-border"
          style={[styles.clip, clipStyle]}
        >
          <Animated.View
            className="bg-card"
            style={[StyleSheet.absoluteFill, discStyle]}
          />
          {Platform.OS === "web" ? (
            // Mama is not drawn on web (components/mama.web.tsx); the app icon stands in, in the dock only.
            <Animated.Image
              accessibilityIgnoresInvertColors
              source={appIcon}
              style={[styles.fill, discStyle]}
            />
          ) : (
            <Animated.View style={[styles.art, artStyle]}>
              <Mama
                onAnimationFinish={
                  playing ? () => finishReaction(playing.id) : undefined
                }
                pose={pose}
                size={MAMA_ART_SIZE}
              />
            </Animated.View>
          )}
        </Animated.View>
        <Pressable
          accessibilityHint={
            bubbleOpen ? "סוגר את השיחה" : "פותח חלון שאלה ליד מאמא"
          }
          accessibilityLabel="לשאול את מאמא"
          accessibilityRole="button"
          accessibilityState={{ expanded: chatting }}
          accessible={docked}
          disabled={!docked}
          onPress={() => (bubbleOpen ? closeBubble() : setBubbleOpen(true))}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {playing && lineOffset ? (
        <Animated.View
          key={playing.id}
          accessibilityElementsHidden
          entering={FadeIn.duration(FADE_MS)}
          exiting={FadeOut.duration(FADE_MS)}
          importantForAccessibility="no-hide-descendants"
          onLayout={(event) => setLineWidth(event.nativeEvent.layout.width)}
          pointerEvents="none"
          style={[
            styles.line,
            {
              opacity: lineWidth > 0 ? 1 : 0,
              transform: [
                { translateX: lineOffset.x },
                { translateY: lineOffset.y },
              ],
            },
          ]}
        >
          {/* NativeWind styles a plain View; an Animated.View drops className on web. */}
          <View className="bg-card border-border rounded-full border px-4 py-2 shadow-sm shadow-black/10">
            <Text variant="label">{playing.line}</Text>
          </View>
        </Animated.View>
      ) : null}
      {chatting && frame && target.mode === "dock" ? (
        <MamaBubble
          layout={bubbleLayout(frame, target.rect, insets.top)}
          onClose={closeBubble}
          onExpand={() => {
            closeBubble();
            router.push(mamaAiHref());
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * A hero with `delayMs` (a loading state) takes Mama only if it lasts that long; until
 * then she stays in the dock. Short waits never move her (design/README.md: under 1s, no Mama).
 */
function useHeroDelay(
  scene: ReturnType<typeof useMamaStage>["scene"],
  mode: StageMode,
): boolean {
  const delayMs = scene.placement === "hero" ? (scene.delayMs ?? 0) : 0;
  const heroKey =
    mode === "hero" && scene.placement === "hero"
      ? `${scene.pose}:${scene.size}`
      : null;
  const [elapsed, setElapsed] = useState<string | null>(null);

  useEffect(() => {
    if (!heroKey || delayMs === 0) {
      return;
    }
    const timer = setTimeout(() => setElapsed(heroKey), delayMs);
    return () => clearTimeout(timer);
  }, [heroKey, delayMs]);

  return heroKey !== null && delayMs > 0 && elapsed !== heroKey;
}

/** The keyboard's height while it is up, 0 while it is down. */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

const styles = StyleSheet.create({
  // Centred, so the box moves by transform only: transforms are physical in RTL on native and web alike.
  stage: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  // The scrim behind the bubble: all four insets, the same in RTL and LTR.
  cover: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  // Absolute, with no insets: centred by the stage like the box, but out of its flow.
  line: { position: "absolute" },
  box: {
    shadowColor: "black",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
  },
  clip: {
    flex: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  art: { width: MAMA_ART_SIZE, height: MAMA_ART_SIZE },
  // An Image keeps its intrinsic size on web unless it is given one.
  fill: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
});
