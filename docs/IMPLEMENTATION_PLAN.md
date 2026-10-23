# SOICHI AI — IMPLEMENTATION PLAN & ARCHITECTURE
**Event:** Google DevFest Cloud Buildathon Hanoi 2026
**Product:** SoiChi AI — Evidence-Based Spending Intelligence for Vietnamese SMEs
**Tagline:** "Hiểu từng khoản chi. Phát hiện từng rủi ro." ("Know the Cost. Understand the Risk. Take Action.")

---

## 1. Executive Summary & Inspection Findings
- **Workspace Inspection:** Repository `d:\code\SoiChi` was inspected. An empty workspace was found. Git repository initialized cleanly.
- **Node Environment:** Node v26.8.2, npm 11.19.1.
- **Goal:** Build a production-grade, demonstrable full-stack MVP meeting all P0 criteria for the Google DevFest Cloud Buildathon Hanoi 2026.
- **Core Philosophy:** AI analyzes. Humans verify. The system executes only approved actions.

---

## 2. Architecture & Tech Stack

### 2.1 Backend (`server/`)
- **Runtime:** Node.js, TypeScript, Express.js.
- **AI Engine:** Official `@google/genai` SDK with multimodal document processing and structured JSON schema extraction. Configurable via `GEMINI_MODEL` (e.g., `gemini-2.5-flash` or `gemini-1.5-flash`).
- **Financial Arithmetic:** `decimal.js` for deterministic, arbitrary-precision financial calculations (price increase %, line sum, VAT, potential exposure).
- **Validation & Schemas:** `zod` for domain payloads and extraction schema enforcement.
- **Persistence & Cloud:**
  - Firebase Admin SDK (Firestore & Auth token verification) when `FIREBASE_SERVICE_ACCOUNT` is supplied.
  - Local resilient JSON-backed data store fallback for zero-friction Golden Demo presentations without requiring external cloud billing.
- **Workflow State Machine:** Server-enforced 4-gate verification lifecycle with automated downstream invalidation if earlier gates are altered.
- **Security:** Rate limiting, CORS, server-only secret isolation, sanitize untrusted document text.

### 2.2 Frontend (`client/`)
- **Framework:** React 19 / Vite / TypeScript.
- **Styling:** Tailwind CSS with custom SoiChi design tokens (Navy `#0F172A`, Teal `#0D9488`, Slate `#F8FAFC`).
- **Icons & Charts:** Lucide React, Recharts.
- **Bilingual i18n:** Centralized localization dictionary (Vietnamese primary, English secondary).
- **Key UX Modules:**
  - **Main Dashboard:** KPI summary cards, spending risk trends, quick actions, "Trải nghiệm Demo 90 giây".
  - **4-Gate Stepper & Workspace:**
    1. *Document Upload:* Drag & drop, PDF/image preview, Live Gemini vs Sample Replay selector.
    2. *Gate 1 (Extraction Verification):* Side-by-side document preview vs editable fields & line items table.
    3. *Gate 2 (Historical Matching):* Candidate matching, packaging/unit awareness, manual baseline override, insufficient evidence warning.
    4. *Gate 3 (Risk Review):* Deterministic findings (Price Increase, Packaging Normalization, Duplicate Invoices, VAT Mismatch, High Value, Deadline Approaching) with mathematical evidence, explainability notes, accept/reject toggles.
    5. *Gate 4 (Action Approval):* Gmail supplier clarification drafts, Google Sheets audit row, Calendar deadline reminder, approval switches.
    6. *Execution & Audit:* Simulated execution mode vs Live Google Workspace mode with audit timeline logging.
  - **Golden Demo Runner:** One-click walkthrough of 3 pre-built scenarios (Scenario A: ABC Tech +27.6%, Scenario B: 10 vs 12 units/case 0% normalization, Scenario C: Duplicate Invoice detection).
  - **Activity & Audit Log:** Searchable, filterable event history.

### 2.3 Shared Domain Types (`shared/`)
- Typed schemas for `InvoiceDocument`, `ExtractedData`, `HistoricalMatch`, `RiskFinding`, `ProposedAction`, `AuditLogEvent`, `VerificationState`.

---

## 3. Implementation Phases & Milestones

### Phase 1: Foundation & Setup
- [x] Workspace inspection and Git initialization.
- [ ] Setup monorepo root: `package.json`, root scripts, `tsconfig.json`, `.gitignore`, `.env.example`.
- [ ] Setup `server/` with Express, TypeScript, Zod, Decimal.js, `@google/genai`, Multer for file uploads.
- [ ] Setup `client/` with Vite, React, Tailwind CSS, Lucide React, Recharts.
- [ ] Generate real synthetic PDF files using `pdf-lib` for Scenarios A, B, and C.

### Phase 2: Core Domain Logic & Risk Engine
- [ ] Deterministic `FinancialRiskEngine` (`decimal.js`):
  - Rule 1: `PRICE_INCREASE` with unit & packaging normalization.
  - Rule 2: `POSSIBLE_DUPLICATE` (tax ID, series, invoice no, amount).
  - Rule 3: `AMOUNT_MISMATCH` (line sums, VAT basis, discount check).
  - Rule 4: `HIGH_VALUE` (configurable, default 20,000,000 VND).
  - Rule 5: `DEADLINE_APPROACHING` (timezone: Asia/Ho_Chi_Minh).
  - Rule 6: `INSUFFICIENT_EVIDENCE` fallback.
- [ ] Unit tests for Risk Engine with Vitest covering all test cases in Part 14.

### Phase 3: Server Workflow State Machine & Services
- [ ] `DocumentExtractionService` (multimodal Gemini 2.5 Flash / 1.5 Flash + structured JSON output).
- [ ] `HumanVerificationService` & State Machine (Gates 1 to 4 with invalidation cascade).
- [ ] `ActionProposalService` (Gmail draft, Sheets row, Calendar event).
- [ ] `WorkspaceExecutionService` (Simulated Mode + Live Google Workspace OAuth adapters).
- [ ] `AuditTrailService` (Immutable event log).

### Phase 4: Frontend Development
- [ ] Modern B2B SaaS Layout (Sidebar, Topbar, Status indicators, Bilingual toggle).
- [ ] Dashboard with KPIs and Demo launch.
- [ ] Interactive 4-Gate Workflow Stepper.
- [ ] Gate 1: Side-by-side document preview and editable table.
- [ ] Gate 2: Historical comparison card with packaging normalization indicators.
- [ ] Gate 3: Risk findings review cards with mathematical breakdown.
- [ ] Gate 4: Action Center with interactive editable drafts and approval toggles.
- [ ] Execution Result & Audit Trail viewer.
- [ ] Golden Demo quick-launcher (Scenarios A, B, C).

### Phase 5: Verification, Testing & Polish
- [ ] End-to-end unit and integration test suite with Vitest.
- [ ] Verify ABC Tech price increase calculation = 27.6%, diff = 2,760,000 VND.
- [ ] Verify Packaging normalization = 0%.
- [ ] Verify Invalidation cascade logic.
- [ ] Production build verification (`npm run build`).

### Phase 6: Documentation & Cloud Deployment Assets
- [ ] Dockerfile & `cloudbuild.yaml` for Google Cloud Run.
- [ ] `README.md`, `docs/ARCHITECTURE.md`, `docs/DEMO_GUIDE.md`, `docs/DEPLOYMENT.md`.
