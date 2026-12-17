import celebrate from "@/assets/mama/mama-celebrate.json";
import chefsKiss from "@/assets/mama/mama-chefs-kiss.json";
import confused from "@/assets/mama/mama-confused.json";
import idle from "@/assets/mama/mama-idle.json";
import love from "@/assets/mama/mama-love.json";
import oops from "@/assets/mama/mama-oops.json";
import point from "@/assets/mama/mama-point.json";
import read from "@/assets/mama/mama-read.json";
import search from "@/assets/mama/mama-search.json";
import sleep from "@/assets/mama/mama-sleep.json";
import snap from "@/assets/mama/mama-snap.json";
import stir from "@/assets/mama/mama-stir.json";
import taste from "@/assets/mama/mama-taste.json";
import thumbs from "@/assets/mama/mama-thumbs.json";
import timer from "@/assets/mama/mama-timer.json";
import wave from "@/assets/mama/mama-wave.json";
import { MAMA_DELAY_MS, mamaLoops, mamaPoster, resolvePose, type MamaPose } from "@/lib/mama-poses";
import { mamaLook, type MamaState } from "@/lib/mama-state-machine";
import LottieView, { type AnimationObject } from "lottie-react-native";
import { useEffect, useState } from "react";
import { AccessibilityInfo, View, type StyleProp, type ViewStyle } from "react-native";

const SOURCES: Record<MamaPose, AnimationObject> = {
  idle: idle as AnimationObject,
  wave: wave as AnimationObject,
  stir: stir as AnimationObject,
  read: read as AnimationObject,
  snap: snap as AnimationObject,
  taste: taste as AnimationObject,
  confused: confused as AnimationObject,
  oops: oops as AnimationObject,
  sleep: sleep as AnimationObject,
  search: search as AnimationObject,
  point: point as AnimationObject,
  "chefs-kiss": chefsKiss as AnimationObject,
  thumbs: thumbs as AnimationObject,
  celebrate: celebrate as AnimationObject,
  love: love as AnimationObject,
  timer: timer as AnimationObject,
};

export type MamaProps = {
  /** The app state Mama is in. The pose comes from the state table; no caller picks one (ADR-025). */
  state: MamaState;
  /** Width and height in points; the canvas is square (design/README.md: 160–220 full screen). */
  size?: number;
  /** Override the pose's default looping. */
  loop?: boolean;
  /** Show Mama only after this many milliseconds. Loading states pass MAMA_DELAY_MS. */
  delayMs?: number;
  /** Only when there is no caption beside her; otherwise she is decorative. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Called when a pose that plays once reaches its end (not when it is cut short). */
  onAnimationFinish?: () => void;
};

/** Mama, the app's grandmother, in one app state (ADR-023, design/README.md). This is the only component that handles a pose. */
export function Mama({ state, size = 160, loop, delayMs = 0, accessibilityLabel, style, onAnimationFinish }: MamaProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [visible, setVisible] = useState(delayMs === 0);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (delayMs === 0) {
      return;
    }
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);

  const box = [{ width: size, height: size }, style];
  if (!visible) {
    return <View importantForAccessibility="no-hide-descendants" style={box} />;
  }

  // A pose with no animation drops to its fallback, so a missing file never leaves Mama blank.
  const pose = resolvePose(mamaLook(state).pose, (candidate) => Boolean(SOURCES[candidate]));
  const loops = mamaLoops(pose, loop);
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? "image" : undefined}
      accessible={Boolean(accessibilityLabel)}
      importantForAccessibility={accessibilityLabel ? "yes" : "no-hide-descendants"}
      style={box}
    >
      <LottieView
        key={pose}
        autoPlay={!reduceMotion}
        loop={loops && !reduceMotion}
        onAnimationFinish={(isCancelled) => {
          if (!isCancelled) {
            onAnimationFinish?.();
          }
        }}
        progress={reduceMotion ? mamaPoster(pose) : undefined}
        resizeMode="contain"
        source={SOURCES[pose]}
        style={{ flex: 1 }}
      />
    </View>
  );
}

export { MAMA_DELAY_MS };
