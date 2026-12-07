import { MAMA_DELAY_MS } from "@/lib/mama-poses";
import { View } from "react-native";

import type { MamaProps } from "./mama";

/**
 * Web keeps Mama's space but does not draw her. lottie-react-native plays on web only
 * through @lottiefiles/dotlottie-react, which fetches its renderer from a CDN at runtime.
 * The app (iOS, Android) plays the Lottie files.
 */
export function Mama({ size = 160, style }: MamaProps) {
  return <View importantForAccessibility="no-hide-descendants" style={[{ width: size, height: size }, style]} />;
}

export { MAMA_DELAY_MS };
