import { colors } from "@/lib/design-tokens";
import { useColorScheme } from "nativewind";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

/**
 * The hero wash (ADR-023): a 150° gradient from wash-peach to wash-rose that fades into
 * canvas by `height`. Sits behind the top of a screen; never behind body text in the middle.
 */
export function Wash({ height = 380 }: { height?: number }) {
  const { colorScheme } = useColorScheme();
  const palette = colors[colorScheme === "dark" ? "dark" : "light"];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id="wash" x1="0" x2="0.5" y1="0" y2="0.87">
            <Stop offset="0" stopColor={palette["wash-peach"]} />
            <Stop offset="1" stopColor={palette["wash-rose"]} />
          </LinearGradient>
          <LinearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0.4" stopColor={palette.canvas} stopOpacity="0" />
            <Stop offset="1" stopColor={palette.canvas} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect fill="url(#wash)" height="100%" width="100%" />
        <Rect fill="url(#fade)" height="100%" width="100%" />
      </Svg>
    </View>
  );
}
