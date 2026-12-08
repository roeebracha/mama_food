The app icon (home screen), the Android adaptive-icon foreground, the login lockup and the wordmark, in design system v2 colors (ADR-023). SVGs are the masters; PNGs are exports for Expo. The wordmark is "מאמא" in Playpen Sans Hebrew 800, in `ink` (#1C1A1E; `-dark` files use dark-theme `ink`, #F4F1EE). The app icon's ground is `brand` (#E4573F).

- `mama-app-icon.png`: 1024×1024, opaque (Expo `icon`). `-180` and `-48` are previews of small sizes.
- `mama-adaptive-foreground.png`: Android adaptive-icon foreground, content inside the 66% safe zone, ground `#E4573F`.
- `mama-logo-login.svg` / `.png` / `@3x.png`: the login lockup; `mama-logo-login-dark.*` for dark mode.
- `mama-wordmark.svg` / `@2x.png`: the wordmark alone; `mama-wordmark-dark.*` for dark mode.
