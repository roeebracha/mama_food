# mama design

The source of truth for mama's look: Mama the character (16 animated poses), the app icon and login logo, design tokens, and usage patterns. It is reference material: nothing here is imported by `apps/mobile` yet. Wiring it in (adding `lottie-react-native`, moving `Mama.tsx` into `apps/mobile/components/mama/`, mapping `tokens.json` into `global.css`) is a separate change.

| Path | What |
| --- | --- |
| `tokens.json` | Colours, type, spacing, radius, shadow (light theme) |
| `mama/mama-<pose>.json` | Lottie animation per pose (512×512, 30fps, transparent) |
| `mama/Mama.tsx` | React Native component that plays a pose |
| `mama/previews/mama-<pose>.webp` | Animated preview per pose |
| `logos/` | App icon, Android adaptive foreground, login lockup, wordmark (SVG masters + PNG exports) |
| `patterns/` | Guidelines for the Mama component and the loading, login, empty, error and toast patterns |
| `source/` | The Python rig that generates every pose and logo; edit here to add a pose |

mama is a family recipe keeper with a grandmother at its heart. Mama is the voice of the app: she stirs while things load, reads your photographed recipes, waves when you come back and dozes on empty screens. Everything here exists to keep her consistent across the product.

## Content fundamentals

- **Mama speaks in the first person, feminine Hebrew** ("אני מערבבת", "קוראת את המתכון"). The app's own labels (buttons, titles) are neutral.
- **Address people in the plural** ("לחצו", "צלמו", "שחזרתם") so copy never assumes a gender.
- **Short and warm.** One line under an animation, at most eight words. A grandmother's warmth, never baby talk, never exclamation-mark spam (one at most).
- **No emoji in UI copy.** Mama's poses carry the emotion.
- **Errors are honest and offer the next step:** "אוי, משהו השתבש. ננסה שוב?", not "Error 500".

## Visual foundations

- **Ground:** every screen sits on `surface`; cards and inputs on `surface-raised` with `shadow-card` and `radius-md`. Use `apricot` as the soft tint behind Mama in badges and highlighted rows.
- **Colour:** `brand` (Mama's apron) is a fill colour: the app icon, illustrations, big shapes. Text never goes in `brand` on a light ground. Primary buttons are `brand-strong` with `on-brand-strong` labels; links are `brand-strong`. `plum` and `plum-deep` (her cardigan) carry headings, the wordmark and selected states. `teal` (her pot) is an illustration and progress accent. `mama-hair` and `mama-skin` belong to the character only.
- **Status:** `success` and `danger` always come with a word or an icon, never colour alone.
- **Type:** headings, buttons and the wordmark in Fredoka (`display`, `title`, `heading`, `button`); everything else in Rubik (`body`, `body-strong`, `caption`). Both cover Hebrew and Latin. Load them from Google Fonts (`@expo-google-fonts/fredoka`, `@expo-google-fonts/rubik` in the app).
- **Shape:** soft and round, like Mama: `radius-pill` buttons and toasts, `radius-md` cards, `radius-lg` sheets. No sharp corners, no hairline-only controls (`line-strong` for input borders).
- **Spacing:** a 4/8 rhythm: `space-3` inside cards, `space-4` screen margins, `space-5` around a full-screen Mama.
- **Focus:** a solid 2px `brand-strong` ring, 2px offset, on every focusable element.
- **Motion:** Mama is the motion. UI transitions stay quick (150–250ms, ease-out) and never compete with her. Respect Reduce Motion: show the pose's still frame instead of playing it (the `Mama` component does this).

## Meet Mama

Curly silver hair, round brown glasses, eyes closed in a smile, rosy cheeks, a plum cardigan with a cream collar and an orange apron. She is warm, a little theatrical, and always busy in the kitchen.

- **Always use the files in `design/mama/`.** Never redraw, trace, recolour or re-proportion her. New poses are added to this system first, from the same rig, so every pose matches.
- **One Mama per screen.** She is the protagonist of the state, not decoration in a list.
- **Grounds:** her files are transparent, drawn for `surface`, `surface-raised` and `apricot`. Do not place her on `brand` (the apron disappears) or on photos.
- **Size:** every animation is a 512×512 canvas with Mama standing in the middle. Show it at 160–220pt for full-screen states, 96–120pt in cards and sheets, 56–64pt in toasts. Below 56pt she stops reading; use the app icon instead.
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

```bash
npx expo install lottie-react-native
```

Copy `design/mama/*.json` and `design/mama/Mama.tsx` into `apps/mobile/components/mama/`. Then:

```tsx
import { Mama } from '@/components/mama/Mama';

// loading
<Mama pose="stir" size={180} />

// after sign-in: wave once, then hand over to the home screen
<Mama pose="wave" size={200} onDone={() => router.replace('/home')} />
```

`Mama` loops "loop" poses, plays "plays once" poses a single time, and shows a still frame when Reduce Motion is on. On the web, play the same JSON with `lottie-web` (or `@lottiefiles/dotlottie-react`). The WebP files are previews and a fallback for places that can't run Lottie (emails, README files, a GIF-only CMS).

### Which pose when

- Waiting under 1s: no Mama, a spinner is enough. 1s and longer: `stir`. Reading a photographed recipe: `read`, then `taste` for the final step, then `chefs-kiss` or `thumbs` on success, `confused` if the photo had no recipe.
- Errors: `oops` for anything that failed; `confused` only when the input itself was the problem.
- Empty lists: `sleep` plus one action button. Coach marks: `point`.
- Never two celebrations in a row: `celebrate` is for milestones only; routine saves get `thumbs`.

## Logos

All marks are in `design/logos/`.

- **App icon (home screen / desktop):** `mama-app-icon.png` (1024×1024, no transparency) is Expo's `icon`. For Android use `mama-adaptive-foreground.png` with `backgroundColor: "#F2783A"` (`brand`). The SVG is the master.
- **Login lockup:** `mama-logo-login.svg` (and `@3x.png`): Mama waving in an `apricot` badge with a `brand` ring, over the `mama` wordmark in `plum-deep`. Use it on the sign-in screen on `surface`, 200–260pt wide, centred, with at least `space-5` clear space. After a successful sign-in, swap it for the `wave` animation.
- **Wordmark:** `mama-wordmark.svg` in `plum-deep`, always lowercase, for headers and the splash screen.
- Don't: put the login lockup on `brand`, recolour the wordmark, rebuild the wordmark in live text, use the app icon inside the app UI, or add a tagline to the lockup.

```json
{
  "expo": {
    "icon": "./assets/images/mama-app-icon.png",
    "android": { "adaptiveIcon": { "foregroundImage": "./assets/images/mama-adaptive-foreground.png", "backgroundColor": "#F2783A" } },
    "splash": { "image": "./assets/images/mama-logo-login@3x.png", "resizeMode": "contain", "backgroundColor": "#FFF6EA" }
  }
}
```

## Iconography

No icon set is defined yet. Until one is, use a single rounded line set at 24pt with 2px strokes in `ink` (or `plum` when selected), and never Mama as an icon.
