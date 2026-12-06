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

צריך Docker Desktop ואת Supabase CLI (גרסה 3.5). גוגל לא עובד מול הסטאק המקומי. נכנסים עם כפתור "כניסת פיתוח".

הסיסמה המקומית, רק לזרע המקומי, היא `mama-local` למשתמשת `dev@mama.local`. זו לא סיסמה של סביבת אמת.

```sh
pnpm install
cp apps/api/.env.local.example apps/api/.env.local
cp apps/mobile/.env.local.example apps/mobile/.env.local
pnpm dev
```

`pnpm dev` בודק ש-Docker רץ, מריץ `supabase start` ואז `supabase db reset` (מיגרציות וזרע), ומפעיל את ה-API ואת Expo. אם מפתחות ה-anon עדיין ריקים, הפקודה מדפיסה `supabase status`. מעתיקים משם את `anon` ואת `service_role` לקבצי `.env.local` ומריצים שוב `pnpm dev`.

פותחים את האפליקציה ב-Expo Go ולוחצים "כניסת פיתוח".

## פענוח תמונה

המפתח של AI Gateway נכתב ב-`apps/api/.env.local` בשם `AI_GATEWAY_API_KEY`. הוא לא נכנס לגיט. `EXTRACTION_MODEL` באותו קובץ הוא מזהה המודל. הדוגמה היא `google/gemini-3.5-flash`. בלי ערך, עבודה מהטלפון נכשלת. הפקודה המקומית בלבד, `extract:one`, משתמשת באותו מזהה, ואם הוא ריק אז במזהה הראשון של סקריפט ההערכה.

```sh
pnpm --filter @mama/api extract:one -- src/eval/fixtures/shakshuka.jpg
```

שלוש תמונות סינתטיות של מתכונים בעברית נמצאות ב-`apps/api/src/eval/fixtures`. כדי ליצור אותן מחדש צריך פונט עברי במערכת, ואז `pnpm --filter @mama/api photos:synthetic`.

בטלפון, `127.0.0.1` הוא הטלפון עצמו. ב-`apps/mobile/.env.local` מחליפים את כתובת ה-Supabase ואת `EXPO_PUBLIC_API_URL` בכתובת ה-LAN של המחשב. ב-`apps/api/.env.local` שמים את אותה כתובת של Supabase ב-`SUPABASE_PUBLIC_URL`, כדי שכתובת ההעלאה החתומה תצביע על המחשב. `SUPABASE_URL` של ה-API נשאר `http://127.0.0.1:54321`. השרת המקומי מאזין על `0.0.0.0`.

## Secrets

Copy `.env.example` to `.env` and fill values locally. Do not commit `.env`. The service-role key and the AI Gateway key are server-only. The phone never calls a model.

## Stack, in one paragraph

Expo (latest stable SDK) for the phone, because the first import is a camera photo or a screenshot and iOS will eventually need the share sheet. react-native-reusables and NativeWind for UI. Supabase for Postgres, Auth, and Storage only — plain Postgres, Apple and Google id tokens, minimal RLS, signed URLs — with an exit plan written in [docs/ADR.md](docs/ADR.md). Extraction is an async job on our API through AI Gateway. The model is not chosen yet; an eval on real handwritten Hebrew photos will choose it.
