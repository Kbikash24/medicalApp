# SvasthPlus (Medical Report Scanner) - Project Analysis

Last updated: 2026-12-05

SvasthPlus lets a user photograph a medical report, has a vision LLM extract and explain every parameter in English and Hindi, and stores the results per user with a health dashboard on top.

## 1. Current features

| Area          | Feature                                                                                                                                                                                                                                                                                                                                                                                               | Status                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Auth          | Clerk sign-up / sign-in with email + password (email code verification)                                                                                                                                                                                                                                                                                                                               | Implemented                                       |
| Auth          | Phone OTP sign-up / sign-in (needs Clerk Phone enabled and SMS available)                                                                                                                                                                                                                                                                                                                             | Implemented, untested on device                   |
| Auth          | Google sign-in (native build only; hidden until Google client IDs are configured)                                                                                                                                                                                                                                                                                                                     | Implemented, needs credentials                    |
| Auth          | Sign out; signed-out users can only reach the auth screens                                                                                                                                                                                                                                                                                                                                            | Implemented                                       |
| Scan          | Camera capture or gallery pick, base64 upload                                                                                                                                                                                                                                                                                                                                                         | Working                                           |
| Scan          | PDF upload; server renders the first 5 pages to images and analyzes them as one report (15 MB limit)                                                                                                                                                                                                                                                                                                  | Implemented                                       |
| Prescription  | Scan a prescription (camera, gallery, PDF): medicines with dose, frequency, duration, timing and plain-language purpose in English and Hindi; unclear handwriting is flagged; save, list and delete per user                                                                                                                                                                                          | Implemented, untested on device                   |
| AI analysis   | Vision LLM extracts parameter, value, unit, normal range, status, explanation                                                                                                                                                                                                                                                                                                                         | Working                                           |
| Language      | English and Hindi summary, explanations and tips                                                                                                                                                                                                                                                                                                                                                      | Working                                           |
| Result view   | Overall status, summary, parameter cards, health tips                                                                                                                                                                                                                                                                                                                                                 | Working                                           |
| Save          | Save a report to MongoDB (in-memory fallback if Mongo is unavailable)                                                                                                                                                                                                                                                                                                                                 | Working                                           |
| History       | List, open, delete saved reports; pull-to-refresh                                                                                                                                                                                                                                                                                                                                                     | Working                                           |
| Dashboard     | Health score, parameter distribution pie, trend line charts, concerns, tips                                                                                                                                                                                                                                                                                                                           | Working, simplistic logic                         |
| Privacy       | Every report is stored with the owner's Clerk user id and only returned to that user                                                                                                                                                                                                                                                                                                                  | Implemented                                       |
| Compliance    | Consent screen after sign-in (English / Hindi), recorded per user and per notice version                                                                                                                                                                                                                                                                                                              | Implemented                                       |
| Compliance    | "AI-generated, not medical advice" banner on every analysis and saved report                                                                                                                                                                                                                                                                                                                          | Implemented                                       |
| Account       | Account screen: delete all reports and the Clerk account, sign out, privacy notice                                                                                                                                                                                                                                                                                                                    | Implemented                                       |
| Medicines     | Medicine list with reminder times and course length; import from a saved prescription (frequency and duration parsed into times and an end date); daily "mark as taken" checklist; alarm-style local reminders (alarm volume, lock screen, exact timing when allowed, Taken and Snooze 10 min buttons, rescheduled on launch and when the app returns to the foreground); Home shows the active count | Implemented, untested on device                   |
| Notifications | Bell on Home opens a Notifications screen: alarm and permission status, "Allow exact alarms", test alarm, today's missed doses (Mark taken) and upcoming doses; red dot on the bell when a dose was missed                                                                                                                                                                                            | Implemented, untested on device (needs a new APK) |
| Backend API   | `/api/health`, `/analyze-report`, `/save-report`, `/reports`, `/reports/{id}` (GET, DELETE), `/compare-reports`                                                                                                                                                                                                                                                                                       | Working; all but `/health` and `/` require auth   |
| Delivery      | EAS Android APK builds, Render backend config                                                                                                                                                                                                                                                                                                                                                         | Working                                           |
| Branding      | SvasthPlus name, logo-based icon, adaptive icon and splash                                                                                                                                                                                                                                                                                                                                            | Implemented                                       |

## 2. Current architecture

```mermaid
flowchart LR
    A[Expo app SDK 58<br/>sign-in / sign-up / index / history / dashboard] -- Bearer Clerk JWT --> B[FastAPI on Render<br/>server.py]
    A -- sign-in, sessions --> K[Clerk]
    B -- verify JWT via JWKS --> K
    B -- Motor --> C[(MongoDB Atlas)]
    B -. fallback .-> D[In-memory list]
    B --> E[emergentintegrations shim<br/>LlmChat]
    E --> F[OpenAI gpt-4.1-mini vision]
```

**Frontend** (`frontend/`)

- Expo SDK 58, React Native 0.88, React 19.3, expo-router, `@clerk/expo`, axios, react-native-gifted-charts.
- `app/_layout.tsx` wraps the app in `ClerkProvider` and uses `Stack.Protected` to separate signed-in and signed-out routes.
- `lib/api.ts` is an axios instance whose interceptor attaches `Authorization: Bearer <Clerk token>`.
- Screens: `index.tsx` (Home: greeting, stats, quick actions), `scan.tsx` (scan/upload and result), `history.tsx`, `dashboard.tsx` (Insights), `account.tsx` (Profile), `consent.tsx`, `sign-in.tsx`, `sign-up.tsx`.
- `components/BottomNav.tsx` is the bottom navigation (Home, Reports, Medicines, Insights, Profile); features not built yet (Ask AI, Track Health, Notifications bell) show a "Soon" badge and a coming-soon message.
- Shared auth pieces: `components/AuthMethodToggle.tsx`, `components/GoogleSignInButton.tsx` (+ `...Native.tsx`), `lib/authStyles.ts`, `lib/phone.ts`.
- `app.config.js` passes Google client IDs into `extra` for EAS builds.

**Backend** (`backend/server.py`, single file)

- FastAPI, models, LLM prompt, Clerk JWT verification (`get_current_user`) and Mongo/memory persistence.
- Auth: RS256 signature checked against the Clerk JWKS (`CLERK_ISSUER` env), plus `exp`, `iat`, `sub`, issuer.
- Storage: MongoDB `reports` collection; each document carries `user_id`. Image bytes are not stored (only a truncated 100-character string).
- LLM: a local shim in `backend/emergentintegrations/` wrapping the OpenAI SDK, key read from `EMERGENT_LLM_KEY`.

**Deploy**

- Backend: Render free tier (`render.yaml`), env vars `MONGO_URL`, `DB_NAME`, `EMERGENT_LLM_KEY`, `CLERK_ISSUER`.
- App: EAS Build (`eas.json`), public env vars `EXPO_PUBLIC_BACKEND_URL` and `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`.

**Tests**

- `tests/test_auth.py`: token required, expired token and wrong issuer rejected, reports isolated per user.
- `backend_test.py` and `analyze_test.py` are older scripts that call a live (old) URL and are not real tests.

## 3. What is missing or still broken

**Security, privacy and compliance**

1. Consent, disclaimer and delete-my-data are implemented. Still needed: a hosted privacy policy URL and the Play Store data-safety form; confirm "Allow users to delete their accounts" is on in Clerk.
2. CORS is restricted to `CORS_ORIGINS` (default: local web dev only) with no credentials; native apps are unaffected.
3. Rate limits are per user and in memory (one process): 120 requests/min overall, 10 scans per 10 min and 60 per day; request bodies are capped at 1 MB (about 21 MB for scan uploads). Limits reset on restart and are not shared across instances.
4. The `azp` claim is not checked (mobile tokens usually have none).
5. Reports saved before auth was added have no `user_id` and are invisible to everyone.

**Reliability**

- The in-memory fallback silently loses data on restart and Render free tier sleeps after 15 minutes (30-60 s cold start looks like "analysis failed").
- LLM JSON parsing is fragile: no schema validation, no retry, no structured-output mode.
- The `language` request field has no real effect; the model always returns both languages.
- PDF and multi-page reports are supported (first 5 pages); file types are detected from the file contents. Still missing: multi-photo capture and OCR confidence checks.
- Log message says "GPT-4o" but the model is `gpt-4.1-mini`.

**Backend debt**

- Unused deps (`python-jose`, `passlib`, `bcrypt`, `litellm`); deprecated `datetime.utcnow` and `@app.on_event`.
- Single 450-line `server.py`; no layered structure.
- `/compare-reports` exists but the app has no screen for it, and it requires Mongo.

**Frontend debt**

- Types and helpers (`getStatusColor`, `HealthParameter`, ...) are duplicated across screens.
- No offline handling, no global store; the language choice is per screen and not persisted.
- Dashboard logic is naive: the first-to-last comparison marks a parameter "improving" whenever the latest status is normal; the health score is a flat average; trends ignore units and report types.
- `index.tsx` is about 900 lines mixing UI and logic.
- Auth screens are English only; Android storage permissions in `app.json` are deprecated.
- `production` EAS profile builds an APK; the Play Store needs an AAB.
- No tests for the app.

**Feature gaps**

- PDF / multi-page upload, real OCR or confidence checks, share and export (PDF for doctors).
- Family profiles, medication and follow-up reminders, push notifications.
- Compare-reports UI, analytics and crash reporting, more languages.

## 4. Features to implement (prioritised)

| Priority | Feature                                                                                                                        | Value                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| P0       | Medical disclaimer, consent screen, delete-my-data (done; privacy policy URL still needed)                                     | Legal and store compliance  |
| P0       | Deploy auth backend: set `CLERK_ISSUER` on Render, redeploy, rebuild APK                                                       | Makes per-user privacy live |
| P0       | Mongo-only persistence with a startup check (done in code: set `REQUIRE_DATABASE=true`; needs a working `MONGO_URL` on Render) | Reliability                 |
| P0       | Rate limiting and image size limit; restrict CORS (done)                                                                       | Cost and abuse control      |
| P1       | Structured LLM output (JSON schema) with validation and one retry                                                              | Fewer failures              |
| P1       | Client-side image compression before upload (PDF support is done)                                                              | Speed and coverage          |
| P1       | Store images (Cloudinary or S3) and show original next to the analysis                                                         | Trust                       |
| P1       | Compare-reports screen (wire up the existing endpoint)                                                                         | Core value                  |
| P1       | Real trend engine: normalised parameter names and units, reference-range aware                                                 | Dashboard accuracy          |
| P2       | Family profiles                                                                                                                | Retention                   |
| P2       | Export / share as PDF                                                                                                          | Utility                     |
| P2       | Reminders and follow-ups (medicine reminders done; doctor follow-ups and refill alerts still to do)                            | Engagement                  |
| P2       | Urgent-value alerts with a "see a doctor" call to action                                                                       | Safety                      |
| P3       | More languages (i18n), Hindi auth screens                                                                                      | Reach                       |
| P3       | Offline cache, biometric lock, theme options                                                                                   | Polish                      |

## 5. Development blueprint

### Target structure

```
frontend/
  app/                  # routes only (thin)
    (auth)/sign-in.tsx, sign-up.tsx
    (tabs)/scan.tsx, history.tsx, dashboard.tsx, profile.tsx
    report/[id].tsx, compare.tsx
  src/
    api/                # client.ts (interceptor already in lib/api.ts), reports.ts
    components/         # ParameterCard, StatusBadge, TipCard, LanguageToggle
    hooks/              # useReports, useAnalyze, useLanguage
    store/              # zustand: language, profile
    utils/status.ts     # single getStatusColor / getStatusIcon
    i18n/               # en.json, hi.json
    types/
backend/
  app/
    main.py
    core/               # config.py, security.py (Clerk verify), logging.py
    models/ schemas/
    routers/            # reports.py, analysis.py, compare.py, account.py
    services/           # llm.py, trends.py, storage.py
    db.py
  tests/                # pytest with mocked LLM and mongomock
```

### Phases

**Phase 0 - Ship what exists (now)**

- Set `CLERK_ISSUER=https://allowing-hare-506.clerk.accounts.dev` on Render and redeploy; rebuild the APK.
- Enable Email + Password (and Phone, if wanted) in Clerk; do not require both email and phone.
- Google sign-in: create Web and Android OAuth clients, add the IDs to `.env` and `eas.json`, add the Android SHA-256 in Clerk.
- Assign or delete legacy reports that have no `user_id`.

**Phase 1 - Compliance and safety**

- Done: disclaimer and consent screen; delete-my-data endpoint and button. Remaining: privacy policy URL.
- Done: per-user rate limits, request size limits, CORS restricted to known origins. Move the limiter to Redis if the backend runs on more than one instance.
- Remove the in-memory fallback.

**Phase 2 - Quality and structure**

- Split `server.py` into routers and services; remove unused deps; replace deprecated APIs.
- Structured LLM output with validation and retry.
- Extract shared frontend components, types and status helpers; persist language choice.
- Client-side image compression.
- Real pytest suite with a mocked LLM.

**Phase 3 - Core product**

- Image storage and side-by-side original view.
- Backend trends service with normalised parameters and units.
- Compare screen, PDF / multi-page upload, urgent-value alerts.

**Phase 4 - Growth**

- Family profiles, PDF export, reminders, more languages.
- Sentry for crashes, product analytics.

**Phase 5 - Release**

- Always-on backend tier (Render free sleeps).
- CI: lint, pytest, EAS build.
- Production EAS profile as AAB; Play Store listing and privacy policy.

### Open decisions

1. Image storage: Cloudinary or S3, or analyse-and-discard for maximum privacy.
2. Monetisation: free, freemium (scan limits) or subscription; affects rate limiting design.
3. Whether phone OTP is a primary sign-in method (SMS cost and delivery in India).

## 6. Configuration reference

| Variable                                     | Where                       | Purpose                                       |
| -------------------------------------------- | --------------------------- | --------------------------------------------- |
| `EXPO_PUBLIC_BACKEND_URL`                    | `frontend/.env`, `eas.json` | Backend base URL                              |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`          | `frontend/.env`, `eas.json` | Clerk publishable key (public)                |
| `EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID`     | `frontend/.env`, `eas.json` | Google sign-in (optional)                     |
| `EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID` | `frontend/.env`, `eas.json` | Google sign-in (optional)                     |
| `CLERK_ISSUER`                               | `backend/.env`, Render      | Clerk Frontend API URL; used to verify tokens |
| `MONGO_URL`, `DB_NAME`                       | `backend/.env`, Render      | MongoDB connection                            |
| `EMERGENT_LLM_KEY`                           | `backend/.env`, Render      | OpenAI API key used by the LLM shim           |

## 7. Running locally

```powershell
# Frontend (run inside frontend/)
cd frontend
npx expo start --clear

# Backend (from the repo root, venv active)
cd backend
uvicorn server:app --reload --port 8000

# Backend tests
python -m pytest tests/test_auth.py -q
```
