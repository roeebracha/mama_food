import { useMamaScene } from "@/components/mama-provider";
import { mamaLook, type MamaState } from "@/lib/mama-state-machine";
import { useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";

type Measured = { x: number; y: number; size: number };

/** The subset of a navigator's events the slot listens to; tabs and stacks both emit them. */
type TransitionEvents = { addListener: (event: "transitionEnd", callback: () => void) => () => void };

/**
 * A place for Mama on a screen where she is the protagonist (loading, empty, processing).
 * It draws nothing: the one Mama on the stage flies here from the dock and back (ADR-025).
 * Put the caption under it, as before. The screen says which state it is in; the pose
 * comes from the state machine (lib/mama-state-machine.ts), never from the screen.
 */
export function MamaSlot({ state, size, delayMs = 0 }: { state: MamaState; size: number; delayMs?: number }) {
  const { pose } = mamaLook(state);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const navigation = useNavigation() as unknown as TransitionEvents;

  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width) => {
      if (width > 0) {
        setMeasured({ x, y, size: width });
      }
    });
  }, []);

  // A pushed screen lays out while it is still sliding in; measure again where it stops.
  useEffect(() => navigation.addListener("transitionEnd", measure), [navigation, measure]);

  useMamaScene(measured ? { placement: "hero", pose, ...measured, delayMs } : null);

  return <View ref={ref} importantForAccessibility="no-hide-descendants" onLayout={measure} style={{ width: size, height: size }} />;
}
