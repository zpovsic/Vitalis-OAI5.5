# Vitalis


**Vitalis** is an AI-powered personal health assistant application designed to help users triage symptoms, analyze medical reports, and manage family health history. It leverages OpenAI GPT-5.5 to provide detailed health insights.

### Key Features

*   **AI Health Analysis (Triage):**
    *   **Multi-Modal Input:** Accepts symptoms via text, voice recording, and file uploads (images or PDFs of medical reports).
    *   **Comprehensive Output:** Returns a detailed analysis including risk assessment (Low to Critical), urgency, possible conditions, recommendations, doctor-ready summaries, medication information, and potential drug interactions.
    *   **Structured Data:** Uses strict JSON schemas with OpenAI to ensure consistent, structured responses (e.g., `RiskScore`, `Medication`, `ConditionDetails`).

*   **Family Health Management:**
    *   **Profiles:** Supports multiple user profiles (e.g., Self, Parent, Child, Partner) to track health data separately for each family member.
    *   **History:** Saves past analyses locally, allowing users to review previous consultations and health trends.

*   **Knowledge Base:**
    *   Generates on-demand, clinically accurate medical articles for specific conditions using AI.

*   **Accessibility & data:**
    *   **Elder Mode:** A dedicated UI toggle that increases font sizes and readability for older users.
    *   **Multi-Language:** Supports real-time translation and analysis in multiple languages (English, Chinese, Spanish, German, Italian, Slovene).
    *   **Privacy-First Design:** Appears to use local storage (AlaSQL, localStorage) for history and profiles, processing data via the API but storing personal context locally.

### Technical Stack

*   **Frontend:** React 19, TypeScript, Vite.
*   **AI Engine:** OpenAI Responses API using the `gpt-5.5` model by default.
*   **Styling:** Tailwind CSS with Lucide React icons.
*   **Data:** `alasql` for local database management.

*Disclaimer: This application is an AI-powered prototype and is not a substitute for professional medical advice, diagnosis, or treatment.*

## Mobile / PWA usage

The app now ships with a manifest and service worker for installability.

- Dev on local network: run `pnpm dev --host` and open the LAN URL on your phone’s browser.
- Production build: `pnpm build` creates `dist` with the manifest and service worker.
- Install as PWA: open the site on Android Chrome, tap the install/Add to Home Screen prompt (or three-dot menu → Install app).
- Offline note: navigation falls back to the cached shell, but API calls still need connectivity.
## Deploy to Vercel

1. Push your code to GitHub (if not already).
2. Go to [vercel.com](https://vercel.com) and import your repository.
3. **Critical:** Add environment variables in Vercel project settings:
    - Name: `VITE_OPENAI_API_KEY` (or `OPENAI_API_KEY`)
    - Value: Your OpenAI API key
    - Optional model override:
      - `VITE_OPENAI_MODEL` (default: `gpt-5.5`)
4. Deploy. Vercel auto-detects Vite and uses the `vercel.json` config.
5. Once deployed, open the Vercel URL on your Android phone and install as PWA.