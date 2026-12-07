# מאמא

אפליקציה לטלפון, בעברית ובכיוון ימין-לשמאל, שאוספת מתכונים מפוזרים — פתק בכתב יד, צילום מסך, ובהמשך גם קישור — למתכון אחד שאפשר לערוך ולבשל ממנו.

Hebrew-first recipe app for Israeli home cooks. This repository is the monorepo: the Expo client, the shared domain contract, and (later) our own API.

## Layout

| Path | What it is |
| --- | --- |
| `apps/mobile` | Expo app (React Native, Expo Router). The MVP. |
| `apps/api` | Our API on Vercel. Decided, not created yet. Business logic lives here, not in Supabase Edge Functions. |
| `packages/shared` | Zod schemas and types for Recipe, Category, and ExtractionJob, plus Hebrew fixtures. |
| `docs/ADR.md` | Decisions so far, in one file. |
| `AGENTS.md` | Working conventions for reviewers and coding agents. |

## Scripts

```sh
pnpm install
pnpm lint
pnpm typecheck
pnpm test
```

The mobile app, once it exists:

```sh
pnpm --filter @mama/mobile start
```

## הרצה מקומית

גוגל לא עובד מול המחשב. נכנסים עם הכפתור "כניסת פיתוח".
הסיסמה המקומית היא `mama-local` למשתמשת `dev@mama.local`. זו סיסמה של הזרע המקומי בלבד.

פעם אחת:

1. התקן [Docker Desktop](https://www.docker.com/products/docker-desktop/) ופתח אותו. הלווייתן צריך לרוץ.
2. התקן Supabase CLI גרסה 3.5. במק: `brew install supabase/tap/supabase`
3. פתח טרמינל בתיקיית הפרויקט והדבק את הבלוק:

```sh
pnpm install
cp apps/api/.env.local.example apps/api/.env.local
cp apps/mobile/.env.local.example apps/mobile/.env.local
pnpm dev
```

4. אם מופיעה בקשה למפתחות, הרץ `supabase status`. העתק את `anon` ואת `service_role` אל `apps/api/.env.local` ואת `anon` אל `apps/mobile/.env.local`. הרץ שוב `pnpm dev`.

כל פעם, על המחשב:

```sh
pnpm dev
```

Expo נשאר בחלון. `w` דפדפן, `i` סימולטור, `a` אנדרואיד, `r` ריענון. `Ctrl+C` עוצר את Expo ואת ה-API.

בטלפון, על אותו Wi-Fi של המחשב:

```sh
pnpm dev:phone
```

סורקים את ה-QR עם Expo Go ולוחצים "כניסת פיתוח".
הכתובות לטלפון חיות רק בהרצה הזו. קבצי `.env.local` נשארים עם `127.0.0.1`, וזה מה שצריך לסימולטור.
אם macOS שואל על חיבורים נכנסים, מאשרים.

## להפעיל מודל אמיתי מקומית

ב-Vercel: AI Gateway → API Keys. יוצרים מפתח. מדביקים אותו ב-`apps/api/.env.local`:

```sh
AI_GATEWAY_API_KEY=המפתח-כאן
```

`EXTRACTION_MODEL` כבר מוגדר בדוגמה כ-`google/gemini-3.5-flash`. המפתח לא נכנס לגיט.
אחרי ההדבקה, עוצרים את `pnpm dev` עם `Ctrl+C` ומריצים שוב `pnpm dev` או `pnpm dev:phone`.
יוצרים מתכון מתמונה באפליקציה. העבודה רצה על ה-API המקומי.

להשוות מודלים על תמונות משלך:

```sh
mkdir -p apps/api/eval/photos
```

שמים שם קבצי jpg, png, או webp. אפשר לשים גם `apps/api/eval/expected/<שם-הקובץ>.json` עם כותרת, שמות מצרכים, ומספר שלבים. ואז:

```sh
pnpm --filter @mama/api eval
```

## פענוח תמונה

המפתח של AI Gateway נכתב ב-`apps/api/.env.local` בשם `AI_GATEWAY_API_KEY`. הוא לא נכנס לגיט. `EXTRACTION_MODEL` באותו קובץ הוא מזהה המודל. הדוגמה היא `google/gemini-3.5-flash`. בלי ערך, עבודה מהטלפון נכשלת. הפקודה המקומית בלבד, `extract:one`, משתמשת באותו מזהה, ואם הוא ריק אז במזהה הראשון של סקריפט ההערכה.

```sh
pnpm --filter @mama/api extract:one -- src/eval/fixtures/shakshuka.jpg
```

שלוש תמונות סינתטיות של מתכונים בעברית נמצאות ב-`apps/api/src/eval/fixtures`. כדי ליצור אותן מחדש צריך פונט עברי במערכת, ואז `pnpm --filter @mama/api photos:synthetic`.

בטלפון מריצים `pnpm dev:phone`. ההרצה הזו שמה ל-Expo את כתובת ה-LAN, ולתהליך ה-API את `SUPABASE_PUBLIC_URL` לאותו מקור, כדי שהעלאה חתומה לא תצביע על `127.0.0.1`. הקבצים לא נערכים. `SUPABASE_URL` של ה-API נשאר `http://127.0.0.1:54321`.

## Secrets

Copy `.env.example` to `.env` and fill values locally. Do not commit `.env`. The service-role key and the AI Gateway key are server-only. The phone never calls a model.

## Stack, in one paragraph

Expo (latest stable SDK) for the phone, because the first import is a camera photo or a screenshot and iOS will eventually need the share sheet. react-native-reusables and NativeWind for UI. Supabase for Postgres, Auth, and Storage only — plain Postgres, Apple and Google id tokens, minimal RLS, signed URLs — with an exit plan written in [docs/ADR.md](docs/ADR.md). Extraction is an async job on our API through AI Gateway. The model is not chosen yet; an eval on real handwritten Hebrew photos will choose it.
