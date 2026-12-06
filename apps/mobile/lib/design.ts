import { Platform, type ViewStyle } from "react-native";

import { type ColorSchemeName } from "./tokens";

export { fontFamily, plateFor, plates, space, type ColorSchemeName } from "./tokens";

export function cardShadow(scheme: ColorSchemeName): ViewStyle {
  if (scheme === "dark") {
    return (
      Platform.select<ViewStyle>({
        ios: {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.4,
          shadowRadius: 16,
        },
        android: { elevation: 3 },
        default: { boxShadow: "0 12px 28px rgba(0, 0, 0, 0.4)" },
      }) ?? {}
    );
  }
  return (
    Platform.select<ViewStyle>({
      ios: {
        shadowColor: "#3A2418",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 18,
      },
      android: { elevation: 2 },
      default: { boxShadow: "0 12px 28px rgba(58, 36, 24, 0.08)" },
    }) ?? {}
  );
}
