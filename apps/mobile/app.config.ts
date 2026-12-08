import type { ExpoConfig } from "expo/config";

import appJson from "./app.json";
import { reversedGoogleScheme } from "./lib/auth/google-scheme.cjs";

const base = appJson.expo;

function googleSchemes(): string[] {
  const schemes = [
    reversedGoogleScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? ""),
    reversedGoogleScheme(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? ""),
  ].filter((scheme): scheme is string => scheme !== null);
  return [...new Set(schemes)];
}

/**
 * Google's installed-app redirect is the reversed client id. The id itself
 * stays in the environment, so the scheme is added only when a build can see it.
 * Bundle id and package are the same: empty here until the owner sets them.
 */
export default (): ExpoConfig => {
  const schemes = ["mama", ...googleSchemes()];
  const bundleIdentifier = process.env.IOS_BUNDLE_IDENTIFIER;
  const androidPackage = process.env.ANDROID_PACKAGE;
  const apple = process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === "true";
  return {
    ...base,
    scheme: schemes.length === 1 ? "mama" : schemes,
    ios: {
      ...base.ios,
      ...(bundleIdentifier ? { bundleIdentifier } : {}),
      ...(apple ? { usesAppleSignIn: true } : {}),
    },
    android: {
      ...base.android,
      ...(androidPackage ? { package: androidPackage } : {}),
    },
    plugins: [
      ...(base.plugins ?? []),
      ["expo-web-browser", { experimentalLauncherActivity: false }],
      ...(apple ? ["expo-apple-authentication"] : []),
    ],
  } as ExpoConfig;
};
