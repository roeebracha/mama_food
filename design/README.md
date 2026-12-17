# mama design

Mama the character (16 animated poses), the app icon, the login lockup, the wordmark and usage patterns, drawn in the colors of design system v2 (ADR-023). Colors, type and spacing are not defined here: they live in `apps/mobile/lib/design-tokens.ts` (mirrored in `global.css`) and in the Design System. The app imports none of these files directly: it ships copies of the logos (`apps/mobile/assets/images/`) and of the poses it uses (`apps/mobile/assets/mama/`), and plays them with `apps/mobile/components/mama.tsx`.

| Path | What |
| --- | --- |
| `mama/mama-<pose>.json` | Lottie animation per pose (512×512, 30fps, transparent) |
| `mama/previews/mama-<pose>.webp` | Animated preview per pose |
| `logos/` | App icon, Android adaptive foreground, login lockup and wordmark, each with a dark variant where it has text (SVG masters + PNG exports) |
| `patterns/` | Guidelines for the Mama component and the loading, login, empty, error and toast patterns |
| `source/` | The Python rig that generates every pose and logo; edit here to add a pose |

mama is a family recipe keeper with a grandmother at its heart. Mama is the voice of the app: she stirs while things load, reads your photographed recipes, waves when you come back and dozes on empty screens. Everything here exists to keep her consistent across the product.

## Content fundamentals

- **Mama speaks in the first person, feminine Hebrew** ("אני מערבבת", "קוראת את המתכון"). The app's own labels (buttons, titles) are neutral.
- **Address people in the plural** ("לחצו", "צלמו", "שחזרתם") so copy never assumes a gender.
- **Short and warm.** One line under an animation, at most eight words. A grandmother's warmth, never baby talk. Mama's own lines may end with one exclamation mark; the app's labels and messages never use one.
- **No emoji in UI copy.** Mama's poses carry the emotion.
- **Errors are honest and offer the next step:** "אוי, משהו השתבש. ננסה שוב?", not "Error 500".

## Visual foundations

The system is "calm colors, playful shapes": see the Design System and ADR-023 for every token. Mama is the one place the palette gets loud.

- **Ground:** screens sit on `canvas`; cards, sheets and inputs on `surface`. Use `brand-soft` as the tint behind Mama in badges and highlighted rows.
- **Colour:** `brand` (coral) is Mama's apron and the app icon's ground. It is never a button fill and never text below 24px; links use `brand-ink`. The primary button is an `ink` pill with `on-ink` text. Category colors (`cat-*`) belong to categories; Mama's cardigan, pot and props are drawn from the same family but are illustration colors only (`source/mama.py`, `C`), never UI tokens.
- **Status:** `success` and `danger` always come with a word or an icon, never colour alone.
- **Type:** headlines in Playpen Sans Hebrew (`display`, `title1`, `title2`, 24px and up); everything else, buttons included, in IBM Plex Sans Hebrew. The wordmark is Playpen 800, outlined in `logos/`.
- **Shape:** pills for buttons, chips and toasts; `rounded-tile` (28) cards; `rounded-sheet` (36) sheets; `rounded-squircle` (22) for small art. `line-strong` for control borders.
- **Spacing:** screen gutter `space-5` (20); `space-5` around a full-screen Mama; `space-2` between Mama and her caption.
- **Focus:** a solid 2px `focus` ring, 2px offset, on every focusable element.
- **Motion:** Mama is the motion. UI transitions stay quick (120–250ms) and never compete with her. Respect Reduce Motion: show the pose's still frame instead of playing it (the `Mama` component does this).

## Meet Mama

Curly silver hair, round dark glasses, eyes closed in a smile, rosy cheeks, a blue cardigan with a white collar and a coral apron. She is warm, a little theatrical, and always busy in the kitchen.

- **Always use the files in `design/mama/`.** Never redraw, trace, recolour or re-proportion her. New poses are added to this system first, from the same rig, so every pose matches.
- **One Mama on screen.** She is the protagonist of the state, not decoration in a list. In the app she stays in a small round dock at the end corner (the left, in RTL) on screens that have no Mama of their own; where a screen shows her large, the same Mama flies out of the dock and grows into place, so there is never a second one (ADR-025).
- **Grounds:** her files are transparent and work on `canvas`, `surface` and `brand-soft` in both themes. Do not place her on `brand` (the apron disappears), on category colors or on photos.
- **Size:** every animation is a 512×512 canvas with Mama standing in the middle. Show it at 160–220pt for full-screen states, 96–120pt in cards and sheets, 56–64pt in toasts and the dock. In the 64pt dock she is drawn at 1.7× and the circle crops her to face and apron; that is a crop, not a re-proportion. Below 56pt she stops reading; use the app icon instead.
- **Mirroring:** `point` points up-right. To point left, flip it horizontally (`transform: [{scaleX: -1}]`). Mirror nothing else (her glasses and hair are asymmetric details people notice).
- **Caption:** put one line of copy in `caption` or `body` under her, `space-2` apart, centred.

## Pose library

Every pose is a Lottie file in `design/mama/` with an animated WebP preview in `design/mama/previews/`. All of them loop seamlessly; the "plays once" poses start and end on the rest pose, so you can play them once and then switch to `idle` or close the screen.

| Pose | Name | File | Plays | Use it for | Mama says |
| --- | --- | --- | --- | --- | --- |
| `idle` | Idle | `mama-idle.json` | loops | Home, onboarding, any calm screen where Mama keeps you company | מה מבשלים היום? |
| `wave` | Wave hello | `mama-wave.json` | plays once, ends at rest | Successful sign-in, welcome back, first launch | שלום! איזה כיף שחזרתם |
| `stir` | Stir the pot | `mama-stir.json` | loops | Default loading: lists, sync, saving | רגע, אני מערבבת… |
| `read` | Read the recipe | `mama-read.json` | loops | AI is extracting a recipe from a photo | קוראת את המתכון… |
| `snap` | Snap a photo | `mama-snap.json` | plays once, ends at rest | Camera capture confirmed, photo uploading | צילמתי! |
| `taste` | Taste | `mama-taste.json` | loops | Last processing step, "almost ready" | עוד רגע, טועמת… |
| `thumbs` | Thumbs up | `mama-thumbs.json` | plays once, ends at rest | Recipe saved, action confirmed | נשמר! |
| `chefs-kiss` | Chef's kiss | `mama-chefs-kiss.json` | plays once, ends at rest | Recipe came out perfect, 5-star rating | יצא מושלם! |
| `celebrate` | Celebrate | `mama-celebrate.json` | plays once, ends at rest | Milestones: first recipe, 10th recipe, streaks | מזל טוב! המתכון הראשון שלכם |
| `love` | Love | `mama-love.json` | loops | Added to favourites, shared with family | נוסף למועדפים |
| `oops` | Oops | `mama-oops.json` | plays once, ends at rest | Generic error, network failure | אוי, משהו השתבש. ננסה שוב? |
| `confused` | Confused | `mama-confused.json` | loops | Photo unreadable, no recipe found in the image | לא הצלחתי לקרוא את התמונה |
| `search` | Search | `mama-search.json` | loops | Searching and filtering recipes | מחפשת… |
| `sleep` | Doze | `mama-sleep.json` | loops | Empty states: no recipes, nothing planned | עוד אין פה מתכונים |
| `point` | Point | `mama-point.json` | loops | Coach marks and onboarding tips (points up-right) | לחצו כאן כדי להוסיף מתכון |
| `timer` | Kitchen timer | `mama-timer.json` | loops | Reminders and cooking timers | הגיע הזמן לבדוק את התנור! |

### In the app (Expo / React Native)

The app plays Mama with `apps/mobile/components/mama.tsx` (`lottie-react-native`). It ships all 16 poses: their JSON is in `apps/mobile/assets/mama/` and their behaviour (loops or plays once, Reduce Motion still frame) in `apps/mobile/lib/mama-poses.ts`. `love` and `timer` ship before their screens (favourites, cooking timers). A new pose is copied from `design/mama/mama-<pose>.json` into `apps/mobile/assets/mama/` and added to `mama-poses.ts`, the `SOURCES` map and the state table below.

Screens do not pick a pose. They report a state, and `apps/mobile/lib/mama-state-machine.ts` maps it to a pose and a line. That table is the code's copy of the one below, lines included; a test checks that every pose the app ships is in it.

| App state | Pose | Line | Where |
| --- | --- | --- | --- |
| `idle` | `idle` | מה מבשלים היום? | The dock, an empty mamaAI chat |
| `loading` | `stir` | רגע, אני מערבבת… | Home and the recipe list, after 1s |
| `photo.sent` | `snap` | צילמתי! | Processing, a photo waiting in the queue |
| `extracting` | `read` | קוראת את המתכון… | Processing, reading a photo or a page |
| `extracting.finishing` | `taste` | עוד רגע, טועמת… | Processing, after 4s of reading |
| `searching` | `search` | מחפשת… | The recipe list, filtered to nothing |
| `empty` | `sleep` | עוד אין פה מתכונים | Home with no categories |
| `coach` | `point` | לחצו כאן כדי להוסיף מתכון | The empty recipe list, pointing at the add button |
| `chatting` | `read` | מאמא חושבת… | The dock and the thread while Mama answers |
| `input_error` | `confused` | לא הצלחתי לקרוא את התמונה | A failed extraction (every failure, until the job says why) |
| `system_error` | `oops` | אוי, משהו השתבש. ננסה שוב? | The library failed to load, a chat answer failed |
| `welcome` | `wave` | שלום! איזה כיף שחזרתם | Dock reaction after sign-in |
| `recipe.opened` / `recipe.saved` / `milestone` | `chefs-kiss` / `thumbs` / `celebrate` | איזה טעים! / נשמר! / מזל טוב! המתכון הראשון שלכם | Dock reactions |
| `favorited` / `timer` | `love` / `timer` | נוסף למועדפים / הגיע הזמן לבדוק את התנור! | Not on a screen yet |

```tsx
import { Mama, MAMA_DELAY_MS } from "@/components/mama";

// loading: no Mama for waits under a second
<Mama delayMs={MAMA_DELAY_MS} pose="stir" size={180} />

// empty list
<Mama pose="sleep" size={160} />
```

`Mama` loops looping poses, plays the others once, and shows a still frame when Reduce Motion is on. On the web build Mama keeps her space but is not drawn: Lottie on web needs `@lottiefiles/dotlottie-react`, which loads its renderer from a CDN. The WebP files are previews and a fallback for places that can't run Lottie (emails, README files, a GIF-only CMS).

### Which pose when

- Waiting under 1s: no Mama, a spinner is enough. 1s and longer: `stir`. Reading a photographed recipe: `snap` while it waits in the queue, `read`, then `taste` once reading has run 4 seconds (the server reports no steps), then `chefs-kiss` or `thumbs` on success, `confused` if the photo had no recipe.
- Errors: `oops` for anything that failed; `confused` only when the input itself was the problem.
- Empty lists: `sleep` plus one action button. Coach marks: `point`.
- Never two celebrations in a row: `celebrate` is for milestones only; routine saves get `thumbs`.

## Logos

All marks are in `design/logos/`.

- **App icon (home screen / desktop):** `mama-app-icon.png` (1024×1024, no transparency) is Expo's `icon`. For Android use `mama-adaptive-foreground.png` with `backgroundColor: "#E4573F"` (`brand`). The SVG is the master.
- **Login lockup:** `mama-logo-login.svg` (and `@3x.png`): Mama waving in a `brand-soft` badge with a `brand` ring, over the wordmark "מאמא" in `ink`. `mama-logo-login-dark` is the same with the wordmark in dark-theme `ink`, for dark mode. Use it on the sign-in screen on `canvas`, 200–260pt wide, centred, with at least `space-5` clear space. After a successful sign-in, swap it for the `wave` animation.
- **Wordmark:** `mama-wordmark.svg` (and `-dark`) is "מאמא" in Playpen Sans Hebrew 800, `ink`, for headers and the splash screen.
- Don't: put the login lockup on `brand`, recolour the wordmark, use the app icon inside the app UI, or add a tagline to the lockup.

```json
{
  "expo": {
    "icon": "./assets/images/mama-app-icon.png",
    "android": { "adaptiveIcon": { "foregroundImage": "./assets/images/mama-adaptive-foreground.png", "backgroundColor": "#E4573F" } },
    "splash": {
      "image": "./assets/images/mama-logo-login@3x.png", "resizeMode": "contain", "backgroundColor": "#F7F5F2",
      "dark": { "image": "./assets/images/mama-logo-login-dark@3x.png", "backgroundColor": "#141316" }
    }
  }
}
```

## Iconography

Lucide (`lucide-react-native`) at 24pt with 2px strokes in `ink` (`text-foreground`), `ink-muted` when secondary. Never Mama as an icon.
