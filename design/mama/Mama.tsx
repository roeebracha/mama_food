// Mama — the mama app's animated character. Drop this file next to the mama-*.json Lottie files.
// Requires: npx expo install lottie-react-native
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleProp, ViewStyle } from 'react-native';
import LottieView from 'lottie-react-native';

import idle from './mama-idle.json';
import wave from './mama-wave.json';
import stir from './mama-stir.json';
import read from './mama-read.json';
import snap from './mama-snap.json';
import taste from './mama-taste.json';
import thumbs from './mama-thumbs.json';
import chefsKiss from './mama-chefs-kiss.json';
import celebrate from './mama-celebrate.json';
import love from './mama-love.json';
import oops from './mama-oops.json';
import confused from './mama-confused.json';
import search from './mama-search.json';
import sleep from './mama-sleep.json';
import point from './mama-point.json';
import timer from './mama-timer.json';

const SOURCES = {
  'idle': idle,
  'wave': wave,
  'stir': stir,
  'read': read,
  'snap': snap,
  'taste': taste,
  'thumbs': thumbs,
  'chefs-kiss': chefsKiss,
  'celebrate': celebrate,
  'love': love,
  'oops': oops,
  'confused': confused,
  'search': search,
  'sleep': sleep,
  'point': point,
  'timer': timer,
} as const;

export type MamaPose = keyof typeof SOURCES;

/** Poses that play once and end on the rest pose. */
const ONCE: MamaPose[] = ['wave', 'snap', 'thumbs', 'chefs-kiss', 'celebrate', 'oops'];

/** Still frame (0..1) shown when Reduce Motion is on. */
const POSTER: Record<MamaPose, number> = {
  'idle': 0.000,
  'wave': 0.357,
  'stir': 0.000,
  'read': 0.111,
  'snap': 0.667,
  'taste': 0.667,
  'thumbs': 0.455,
  'chefs-kiss': 0.513,
  'celebrate': 0.370,
  'love': 0.100,
  'oops': 0.455,
  'confused': 0.417,
  'search': 0.000,
  'sleep': 0.000,
  'point': 0.455,
  'timer': 0.139,
};

type Props = {
  pose: MamaPose;
  /** Rendered width and height in points (the canvas is square). */
  size?: number;
  /** Override the default looping for this pose. */
  loop?: boolean;
  /** Called when a play-once pose finishes. */
  onDone?: () => void;
  /** Accessible description; defaults to hidden (Mama is decorative next to her caption). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Mama({ pose, size = 160, loop, onDone, accessibilityLabel, style }: Props) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const loops = loop ?? !ONCE.includes(pose);
  return (
    <LottieView
      key={pose}
      source={SOURCES[pose]}
      autoPlay={!reduceMotion}
      loop={loops && !reduceMotion}
      progress={reduceMotion ? POSTER[pose] : undefined}
      onAnimationFinish={(cancelled) => { if (!cancelled && !loops) onDone?.(); }}
      resizeMode="contain"
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      style={[{ width: size, height: size }, style]}
    />
  );
}
