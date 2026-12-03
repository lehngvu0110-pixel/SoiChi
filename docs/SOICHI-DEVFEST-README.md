# SoiChi AI — Evidence-Based Spending Intelligence for Vietnamese SMEs

> **Tagline:** "Know the Cost. Understand the Risk. Take Action."  
> **Vietnamese:** "Hiểu từng khoản chi. Phát hiện từng rủi ro."  
> **Submission:** Google DevFest Cloud Buildathon Hanoi 2026

[![Built with Node.js & TypeScript](https://img.shields.io/badge/Full--Stack-TypeScript-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Powered by Google Gemini 3.5](https://img.shields.io/badge/Gemini-3.5_Flash-4285F4?logo=google)](https://aistudio.google.com/)
[![React 18 & Vite](https://img.shields.io/badge/Frontend-React_18_+_Vite-61DAFB?logo=react)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind_CSS-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)
[![Target: Google Cloud Run](https://img.shields.io/badge/Deployment-Cloud_Run-4285F4?logo=google-cloud)](https://cloud.google.com/run)

---

## 💡 The Core Problem

Vietnamese SMEs process hundreds of supplier quotations, paper invoices, and payment requests every month. Employees manually read documents, compare prices in spreadsheets, calculate VAT, and draft supplier emails.

Crucially:
- **Unexpected price increases** (+20% to +30%) go unnoticed before managerial payment approval.
- **Packaging trickery** (changing from 10-unit boxes to 12-unit boxes) creates confusion or false alarms.
- **Duplicate invoices** risk double payment.
- **Generic AI OCR tools hallucinate numbers** and lack financial accountability.

---

## 🛡️ The SoiChi AI Solution

SoiChi AI is not an OCR wrapper. It is an **AI-powered, evidence-based spending intelligence and approval assistant**.

### Core Philosophy:
> **"AI analyzes. Humans verify. The system executes only approved actions."**

### The 4 Human Verification Gates (Mandatory Control Checkpoints):
1. **GATE 1 — Extraction Verification:** Split-screen side-by-side verification of original PDF vs structured fields.
2. **GATE 2 — Historical Comparison Verification:** Matches previous purchase contracts with packaging unit normalization.
3. **GATE 3 — Financial Risk Review:** Evaluates deterministic risk findings with mathematical formulas.
4. **GATE 4 — Action Approval:** Human review of Gmail drafts, Google Sheets logs, and Calendar reminders before execution.
5. **Verification Invalidation Cascade:** If a user edits financial figures at Gate 1, all subsequent gates and approvals are automatically invalidated ($v1 \rightarrow v2$).

---

## 🚀 Experience the 90-Second Golden Demo

The application includes a prominent **"Trải nghiệm Demo 90 giây"** button with 3 real synthetic scenarios:

1. **Scenario A — ABC Tech 27.6% Price Increase:**
   - Network Switch X100 unit price increased from 500,000 to 638,000 VND.
   - Calculates **+27.6%** increase and **2,760,000 VND** potential extra exposure for 20 units.
   - Proposes Gmail supplier clarification draft and Google Calendar reminder.
2. **Scenario B — False Positive Prevention (Packaging Normalization):**
   - A4 paper changed packaging from 10-ream case (500k) to 12-ream case (600k).
   - Normalizes both to 50,000 VND/ream $\rightarrow$ **0% unit increase**. Prevents unnecessary disputes.
3. **Scenario C — Duplicate Invoice Detection:**
   - Identifies duplicate supplier tax ID and invoice number matching an already disbursed record.

---

## 🛠️ Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts.
- **Backend:** Node.js, Express, TypeScript, Zod, Decimal.js, `@google/genai` SDK, `pdf-lib`.
- **Google Cloud Services:**
  - Gemini API (Multimodal 3.5 Flash).
  - Google Cloud Run (Containerized deployment).
  - Gmail API (Draft generation).
  - Google Sheets API (Audit ledger).
  - Google Calendar API (Payment deadline reminders).
- **Persistence & Security:**
  - Firebase Admin SDK (Firestore & Auth token validation).
  - Resilient local persistence for zero-cost demo.
  - Server-side secret isolation with rate limiting.

---

## ⚡ Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Build shared types & generate synthetic PDFs
npm run build --workspace=shared
npx tsx server/src/fixtures/runGenerate.ts

# 3. Run automated test suite
npm test

# 4. Start development server (Frontend on 5173, Backend on 5000)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🧪 Automated Testing Suite

Vitest tests cover all 14 mandatory test requirements:
```bash
npm test
```
- ✅ ABC Tech price increase equals 27.6%
- ✅ Potential exposure equals 2,760,000 VND
- ✅ Packaging normalization produces 0% increase
- ✅ Arithmetic mismatches flagged
- ✅ Missing historical baseline flags insufficient evidence
- ✅ Duplicate invoices flagged
- ✅ Editing verified data invalidates downstream gates
- ✅ Outdated and unapproved actions cannot execute
- ✅ Concurrency guard prevents duplicate executions
- ✅ Simulated Mode produces safe simulated resource IDs

---

## 📖 Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [Golden Demo Guide](docs/DEMO_GUIDE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

---
*Built for Google DevFest Cloud Buildathon Hanoi 2026.*

## SoiChi PayGuard — MoMo track
See [PayGuard handoff and pre-existing assets](docs/PAYGUARD.md). The new review workflow is available at `/payguard`.
