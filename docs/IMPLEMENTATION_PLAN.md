# SOICHI AI — IMPLEMENTATION PLAN & ARCHITECTURE
**Event:** Google DevFest Cloud Buildathon Hanoi 2026
**Product:** SoiChi AI — Evidence-Based Spending Intelligence for Vietnamese SMEs
**Tagline:** "Hiểu từng khoản chi. Phát hiện từng rủi ro." ("Know the Cost. Understand the Risk. Take Action.")

---

## 1. Executive Summary & Inspection Findings
- **Workspace Inspection:** Repository `d:\code\SoiChi` was inspected. Git repository initialized cleanly.
- **Node Environment:** Node v26.8.2, npm 11.19.1.
- **Goal:** Build a production-grade, demonstrable full-stack MVP meeting all P0 criteria for the Google DevFest Cloud Buildathon Hanoi 2026.
- **Core Philosophy:** AI analyzes. Humans verify. The system executes only approved actions.

---

## 2. Architecture & Tech Stack

### 2.1 Backend (`server/`)
- **Runtime:** Node.js, TypeScript, Express.js.
- **AI Engine:** Official `@google/genai` SDK with multimodal document processing and structured JSON schema extraction. Configurable via `GEMINI_MODEL` (default: `gemini-2.5-flash`). Reuses SDK client instance across requests.
- **Financial Arithmetic:** `decimal.js` for deterministic, arbitrary-precision financial calculations (price increase %, line sum, VAT, potential exposure).
- **Validation & Schemas:** `zod` for domain payloads and extraction schema enforcement.
- **Persistence & Cloud:**
  - In-memory repository with verified baseline seed data and session-isolated reset for zero-friction Golden Demo presentations without external billing dependencies.
  - *Note on Persistence Limits:* In-memory storage resets on server process restart. For multi-instance Cloud Run production deployments, Google Cloud Firestore / Firebase Admin SDK integration is configured as the persistent store.
- **Workflow State Machine:** Server-enforced 4-gate verification lifecycle with automated downstream invalidation if canonical business data is altered.
- **Security:** Strict CORS origin binding, Multer MIME-type and file-size enforcement, server-only secret isolation (no client-side API keys), structured error handling with appropriate HTTP status codes (400, 413, 415).

### 2.2 Frontend (`client/`)
- **Framework:** React 19 / Vite / TypeScript.
- **Styling:** Tailwind CSS with custom SoiChi design tokens (Navy `#0F172A`, Teal `#0D9488`, Slate `#F8FAFC`).
- **Icons & Charts:** Lucide React, Recharts.
- **Bilingual i18n:** Centralized localization dictionary with strict TypeScript typing ensuring key symmetry between Vietnamese (primary) and English (secondary).
- **Key UX Modules:**
  - **Main Dashboard:** Dynamic KPI summary cards and category spending charts derived from live API records, quick actions, "Trải nghiệm Demo 90 giây".
  - **4-Gate Stepper & Workspace:**
    1. *Document Upload:* Drag & drop, PDF/image preview, Live Gemini vs Sample Replay selector, with honest error recovery and retry options.
    2. *Gate 1 (Extraction Verification):* Side-by-side document preview vs editable fields & line items table.
    3. *Gate 2 (Historical Matching):* Candidate matching with supplier tax ID isolation, packaging/unit normalization, manual baseline overrides, and insufficient evidence warnings.
    4. *Gate 3 (Risk Review):* Deterministic findings (Price Increase, Packaging Normalization, Duplicate Invoices, VAT Mismatch, High Value, Deadline Approaching) with mathematical evidence, explainability notes, accept/reject toggles.
    5. *Gate 4 (Action Approval):* Gmail supplier clarification drafts with supplier-specific email assignment, Google Sheets audit row, Calendar deadline reminder, approval switches.
    6. *Execution & Audit:* Safe Simulated execution mode vs Live Google Workspace mode with audit timeline logging.
  - **Golden Demo Runner:** One-click walkthrough of 3 pre-built scenarios (Scenario A: ABC Tech +27.6%, Scenario B: 10 vs 12 units/case 0% normalization, Scenario C: Duplicate Invoice detection).
  - **Activity & Audit Log:** Searchable, filterable event history.

### 2.3 Shared Domain Types (`shared/`)
- Typed schemas for `InvoiceDocument`, `ExtractedData`, `HistoricalMatch`, `RiskFinding`, `ProposedAction`, `AuditLogEvent`, `VerificationState`, `DashboardMetrics`.

---

## 3. Implementation Phases & Milestones

### Phase 1: Foundation & Setup
- [x] Workspace inspection and Git initialization.
- [x] Setup monorepo root: `package.json`, root scripts, `tsconfig.json`, `.gitignore`, `.env.example`.
- [x] Setup `server/` with Express, TypeScript, Zod, Decimal.js, `@google/genai`, Multer for file uploads.
- [x] Setup `client/` with Vite, React, Tailwind CSS, Lucide React, Recharts.
- [x] Generate real synthetic PDF files using `pdf-lib` for Scenarios A, B, and C.

### Phase 2: Core Domain Logic & Risk Engine
- [x] Deterministic `FinancialRiskEngine` (`decimal.js`):
  - [x] Rule 1: `PRICE_INCREASE` with unit & packaging normalization.
  - [x] Rule 2: `POSSIBLE_DUPLICATE` (tax ID, series, invoice no, amount).
  - [x] Rule 3: `AMOUNT_MISMATCH` (line sums, VAT basis, discount check).
  - [x] Rule 4: `HIGH_VALUE` (configurable, default 20,000,000 VND).
  - [x] Rule 5: `DEADLINE_APPROACHING` (timezone: Asia/Ho_Chi_Minh) with injectable clock.
  - [x] Rule 6: `INSUFFICIENT_EVIDENCE` fallback.
- [x] Unit tests for Risk Engine with Vitest covering core financial calculation cases.

### Phase 3: Server Workflow State Machine & Services
- [x] `DocumentExtractionService` (multimodal Gemini 2.5 Flash + structured JSON output with client reuse).
- [x] `HumanVerificationService` & State Machine (Gates 1 to 4 with canonical data hash invalidation cascade).
- [x] `ActionProposalService` (Gmail draft with isolated recipient addresses, Sheets row, Calendar event).
- [x] `WorkspaceExecutionService` (Simulated Mode + Live Google Workspace OAuth adapters with idempotency).
- [x] `AuditTrailService` (Immutable event log).

### Phase 4: Frontend Development
- [x] Modern B2B SaaS Layout (Sidebar, Topbar, Status indicators, strictly-typed bilingual toggle).
- [x] Dashboard with live KPIs, dynamic spending category charts, and Demo launcher.
- [x] Interactive 4-Gate Workflow Stepper.
- [x] Gate 1: Side-by-side document preview and editable table.
- [x] Gate 2: Historical comparison card with packaging normalization indicators.
- [x] Gate 3: Risk findings review cards with mathematical breakdown.
- [x] Gate 4: Action Center with interactive editable drafts and approval toggles.
- [x] Execution Result & Audit Trail viewer.
- [x] Golden Demo quick-launcher (Scenarios A, B, C).

### Phase 5: Verification, Testing & Polish
- [x] Comprehensive regression and integration test suite with Vitest.
- [x] Verify ABC Tech price increase calculation = 27.6%, diff = 2,760,000 VND.
- [x] Verify Packaging normalization = 0% for 10 vs 12 units/package.
- [x] Verify Invalidation cascade logic and idempotency on re-verification.
- [x] Production build verification (`npm run build`).
- [x] End-to-end browser QA audit with Playwright (`tests/e2e-audit.mjs`).

### Phase 6: Documentation & Cloud Deployment Assets
- [x] Dockerfile & `cloudbuild.yaml` for Google Cloud Run.
- [x] `README.md`, `docs/ARCHITECTURE.md`, `docs/DEMO_GUIDE.md`, `docs/DEPLOYMENT.md`.
- [x] `docs/RELEASE_FIX_REPORT.md` (Independent stabilization and audit fix report).
