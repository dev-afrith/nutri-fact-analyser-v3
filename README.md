# Nutrition Fact Analyzer

**Live App:** [nutrifactanalyser.vercel.app](https://nutrifactanalyser.vercel.app/)

AI-powered personalized nutrition tracker, meal photo and nutrition label scanner, USDA FoodData Central lookup, allergy guardrails, dietary intake gap intelligence, smart food replacements, and context-aware nutrition coach with Firebase Authentication & Cloud Firestore sync.

---

## Features

- **Multi-Mode AI Scanner:** Capture meals or nutrition labels via webcam, upload/drag-and-drop images, test with a sample Thali meal, compare two packaged products side-by-side, or scan restaurant menus.
- **Allergy Guardrails:** Automated allergen and derivative detection tailored to your personal dietary restrictions.
- **Dietary Intake Gap Intelligence:** Tracks macro and micronutrient trends to identify nutritional deficiencies and intake gaps over time.
- **Smart Food Replacements & Recommendations:** Suggests healthier ingredient swaps and personalized meal recommendations based on your goals.
- **Context-Aware AI Nutrition Coach:** Interactive chatbot grounded in your logged meals, health profile, and nutrition targets.
- **Nutrition Calculator & History:** Built-in macro/calorie calculator, historical intake analytics with charts, and PDF report exports (`jsPDF`).
- **Cloud Sync & Offline PWA:** Google Sign-In via Firebase Authentication, real-time Cloud Firestore persistence, and Progressive Web App (`vite-plugin-pwa`) support.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Motion, Lucide Icons, jsPDF, PWA (`vite-plugin-pwa`)
- **Backend / Serverless API:** Express (`api/index.ts`, `server.ts`) powered by `@google/genai` with multi-key round-robin rotation & failover (`api/_lib/geminiKeyPool.ts`)
- **Auth & Cloud Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore (`firestore.rules`)
- **Deployment:** Vercel (`vercel.json`) on Node.js `22.x`

---

## Project Structure

```text
├── api/
│   ├── _lib/geminiKeyPool.ts   # Multi-key Gemini rotation & failover logic
│   └── index.ts                # Serverless Express API endpoints
├── db/                         # Database helpers & schemas
├── public/                     # Static assets & PWA icons
├── src/
│   └── views/                  # Application views (Dashboard, Scanner, Allergy, Deficiency, Coach, etc.)
├── firestore.rules             # Cloud Firestore security rules
├── server.ts                   # Local Express + Vite development/production server
├── vercel.json                 # Vercel build & routing configuration
└── package.json
```

---

## Local Development

### Prerequisites

- **Node.js** `22.x`
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)
- A **Firebase project** with Authentication (Google provider) and Cloud Firestore enabled

### Setup

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/dev-afrith/nutri-fact-analyser-v3.git](https://github.com/dev-afrith/nutri-fact-analyser-v3.git)
   cd nutri-fact-analyser-v3
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and set your `GEMINI_API_KEY` (and optional variables listed below).

4. **Start the development server** (`http://localhost:3000`):
   ```bash
   npm run dev
   ```

---

## Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | **Yes** | Primary server-side Google Gemini API key for food scanning, allergen analysis, and AI coach |
| `GEMINI_API_KEY_SECONDARY` | No | Secondary backup Gemini API key for automatic failover |
| `GEMINI_API_KEY_2` / `GEMINI_API_KEY_3` | No | Additional numbered backup Gemini API keys |
| `GEMINI_API_KEYS` | No | Comma-separated list of Gemini API keys for pool rotation |
| `GEMINI_MODEL` | No | Primary Gemini model override (e.g., `gemini-2.5-flash`) |
| `GEMINI_FAST_MODEL` | No | Fast/lightweight Gemini model override (e.g., `gemini-2.5-flash-lite`) |
| `APP_URL` | No | Application base URL (defaults to `http://localhost:3000`) |
| `VITE_USDA_API_KEY` | No | Optional USDA FoodData Central API key for nutrition lookup fallback |

---

## Available Scripts

- `npm run dev` — Start Express + Vite dev server on port `3000`
- `npm run build` — Build frontend bundle into `dist/`
- `npm run start` — Serve production build with Node `22`
- `npm run preview` — Preview the production Vite build locally
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run unit test suite (`tsx --test`)
- `npm run clean` — Remove `dist/` and compiled server artifacts

---

## Deploying to Vercel via GitHub

1. Push this repository to GitHub (`.env`, `.env.*`, `node_modules`, and local tool caches are excluded in `.gitignore`).
2. Import the repository into **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist` — configured automatically via `vercel.json`).
3. Add your **Environment Variables** (`GEMINI_API_KEY` and any optional keys/overrides) in **Vercel Project Settings**.
4. Deploy on Vercel, then open **Firebase Console → Authentication → Settings → Authorized domains** and add your deployed domain (`nutrifactanalyser.vercel.app` or your custom domain) so Google Sign-In works in production.
5. Publish `firestore.rules` to your Firestore database in the Firebase Console.
