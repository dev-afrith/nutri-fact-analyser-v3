# Nutrition Fact Analyzer

AI-powered personalized nutrition tracker, meal photo and nutrition label scanner, USDA FoodData Central lookup, allergy guardrails, dietary intake gap intelligence, smart food replacements, and context-aware nutrition coach with Firebase Authentication & Cloud Firestore sync.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Motion, Lucide Icons, PWA (`vite-plugin-pwa`)
- **Backend / Serverless API**: Express (`api/index.ts`) with multi-key Gemini rotation & failover (`api/_lib/geminiKeyPool.ts`)
- **Auth & Cloud Database**: Firebase Authentication (Google Sign-In) & Cloud Firestore (`firestore.rules`)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a local environment file from the template:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` inside `.env`.
3. Start the development server (`http://localhost:3000`):
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run build` — Build frontend bundle into `dist/`
- `npm run start` — Serve production build with Node 22
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run unit test suite (`node:test`)

## Deploying to Vercel via GitHub

1. Push this repository to GitHub (`.env`, `.env.*`, `node_modules`, and local tool caches are excluded in `.gitignore`).
2. Import the repository in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist` — configured automatically via `vercel.json`).
3. Add **Environment Variables** in Vercel Project Settings:
   - `GEMINI_API_KEY` (Required for AI food scanning, allergen derivative analysis, and AI nutrition coach)
   - Optional failover keys: `GEMINI_API_KEY_SECONDARY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, or comma-separated `GEMINI_API_KEYS`
   - Optional model overrides for standard Google AI Studio keys: `GEMINI_MODEL` and `GEMINI_FAST_MODEL` (e.g. `gemini-2.5-flash` / `gemini-2.5-flash-lite`)
   - Optional `VITE_USDA_API_KEY`
4. Deploy on Vercel, then open **Firebase Console → Authentication → Settings → Authorized domains** and add your deployed `*.vercel.app` (or custom) domain so Google Sign-In works in production.
5. Ensure `firestore.rules` is published to your Firestore database in Firebase Console.
