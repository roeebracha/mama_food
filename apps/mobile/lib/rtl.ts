import { I18nManager } from "react-native";

/**
 * Hebrew is the product language, including on a phone set to English.
 * On a native build, `forceRTL` applies after the next reload. Web uses
 * `dir="rtl"` in `app/+html.tsx` as well, so the first paint is already RTL.
 */
export function enforceRtl() {
  I18nManager.allowRTL(true);
  if (!I18nManager.isRTL) {
    I18nManager.forceRTL(true);
  }
}
