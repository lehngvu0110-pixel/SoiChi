# SOICHI AI — SYSTEM ARCHITECTURE & TECHNICAL SPECIFICATION
**Project:** SoiChi AI — Evidence-Based Spending Intelligence for Vietnamese SMEs  
**Tagline:** "Hiểu từng khoản chi. Phát hiện từng rủi ro." ("Know the Cost. Understand the Risk. Take Action.")  
**Event:** Google DevFest Cloud Buildathon Hanoi 2026

---

## 1. High-Level Architectural Overview

SoiChi AI solves the manual, disconnected, and error-prone expense approval workflow in Vietnamese SMEs.

Unlike traditional OCR solutions that merely output raw text or generic chatbots that hallucinate numbers, SoiChi AI is built on the fundamental philosophy:
> **"AI analyzes. Humans verify. The system executes only approved actions."**

```
Uploaded Document (PDF / Images)
             │
             ▼
   [Gemini Multimodal] ──▶ Structured Financial JSON Schema
             │
             ▼
 ╔═══════════════════════════════════════════════════════════╗
 ║  GATE 1: Human Verification of Extracted Information      ║
 ╚═══════════════════════════════════════════════════════════╝
             │ (Verified Data Hash)
             ▼
 [Historical Matching Engine] ──▶ Baseline Retrieval & Unit Normalization
             │
             ▼
 ╔═══════════════════════════════════════════════════════════╗
 ║  GATE 2: Human Verification of Historical Comparison      ║
 ╚═══════════════════════════════════════════════════════════╝
             │ (Confirmed Baseline)
             ▼
 [Deterministic Risk Engine] ──▶ Arbitrary-Precision Math (Decimal.js)
             │
             ▼
 ╔═══════════════════════════════════════════════════════════╗
 ║  GATE 3: Human Review of Financial Risk Findings          ║
 ╚═══════════════════════════════════════════════════════════╝
             │ (Accepted Findings)
             ▼
 [Action Proposal Service] ──▶ Gmail Draft, Sheets Row, Calendar Event
             │
             ▼
 ╔═══════════════════════════════════════════════════════════╗
 ║  GATE 4: Human Approval of Business Actions               ║
 ╚═══════════════════════════════════════════════════════════╝
             │
             ▼
 [Workspace Execution Engine] ──▶ Simulated Mode / Live Google Workspace
             │
             ▼
 [Immutable Audit Trail] ──▶ SHA-256 Hash + Actor + Timestamp
```

---

## 2. Monorepo Organization

```
d:\code\SoiChi\
├── shared/                     # Pure TypeScript domain contracts
│   ├── src/index.ts            # Types, Zod schemas, Gate & Risk enums
│   └── package.json
├── server/                     # Node.js + Express backend
│   ├── src/
│   │   ├── risk-engine/        # FinancialRiskEngine.ts (Decimal.js rules)
│   │   ├── services/           # Extraction, Matching, Verification, Action, Execution, Audit
│   │   ├── repositories/       # DocumentRepository.ts (Persistence abstraction)
│   │   ├── fixtures/           # Synthetic PDF generators & scenario fixtures
│   │   └── index.ts            # REST API & Express server
│   ├── tests/                  # Vitest comprehensive unit & integration tests
│   └── fixtures/               # Generated synthetic PDF files
├── client/                     # React 19 + Vite + Tailwind CSS frontend
│   ├── src/
│   │   ├── components/         # Layout, Stepper, Gate 1-5 cards, Demo modal
│   │   ├── pages/              # Dashboard, DocumentWorkflow, DocumentList, AuditLog, Integrations
│   │   ├── locales/            # vi.ts (default), en.ts (secondary)
│   │   ├── contexts/           # LanguageContext.tsx
│   │   └── services/           # api.ts (Backend HTTP client)
├── docs/                       # Architecture, Implementation Plan, Demo Guide, Deployment
├── Dockerfile                  # Multi-stage production container for Cloud Run
└── cloudbuild.yaml             # Google Cloud Build deployment definition
```

---

## 3. Core Engine Specifications

### 3.1 Multimodal Extraction (`DocumentExtractionService`)
- Integrates the official `@google/genai` SDK.
- Multimodal input: Handles native PDF byte buffers and images (JPG/PNG).
- Configurable model via `GEMINI_MODEL` (default: `gemini-2.5-flash`).
- Output format: Strictly validated against `ExtractedDocumentDataSchema` using `Zod`.
- Strict truthfulness: Missing or uncertain fields remain `null`. Missing API key displays clear configuration instruction without silent failures.

### 3.2 Deterministic Risk Engine (`FinancialRiskEngine`)
The AI model is **never** the authoritative arithmetic evaluator. Calculations are executed in pure TypeScript using `Decimal.js` to eliminate IEEE-754 floating-point inaccuracies.

- **Rule 1: PRICE_INCREASE & Packaging Normalization:**
  $$\text{Percentage Increase} = \frac{\text{New Normalized Price} - \text{Old Normalized Price}}{\text{Old Normalized Price}} \times 100$$
  $$\text{Potential Price Exposure} = (\text{New Unit Price} - \text{Old Unit Price}) \times \text{Proposed Quantity}$$
  *Packaging Normalization:* Detects packaging unit variations (e.g. 10 ream/case at 500k vs 12 ream/case at 600k) and normalizes both to 50,000 VND/ream $\rightarrow$ 0% false positive alert.
- **Rule 2: POSSIBLE_DUPLICATE:**
  Checks composite key `[SupplierTaxId + DocumentNumber + Amount + IssueDate]`.
- **Rule 3: AMOUNT_MISMATCH:**
  Independently verifies: $\text{Quantity} \times \text{UnitPrice} - \text{Discount} = \text{LineTotal}$, $\sum \text{LineTotals} = \text{Subtotal}$, and $\text{Subtotal} + \text{VAT} = \text{TotalAmount}$.
- **Rule 4: HIGH_VALUE:**
  Flags documents with total $\ge 20,000,000\text{ VND}$.
- **Rule 5: DEADLINE_APPROACHING:**
  Computes days remaining relative to `Asia/Ho_Chi_Minh` timezone.
- **Rule 6: INSUFFICIENT_EVIDENCE:**
  When historical records do not exist or are rejected, displays *"Chưa đủ dữ liệu lịch sử để đánh giá mức tăng giá."*

### 3.3 Four-Gate Verification State Machine & Invalidation Cascade
- **Gate 1:** Verifies extracted fields with a split-screen side-by-side view.
- **Gate 2:** Verifies historical baseline match.
- **Gate 3:** Reviews risk findings. Only accepted findings transition to proposals.
- **Gate 4:** Approves business actions.
- **Invalidation Cascade (Critical Feature):**
  If a user modifies financial figures at Gate 1 after prior confirmations:
  1. Previous extraction verification is invalidated.
  2. Document version increments ($v1 \rightarrow v2$).
  3. Gates 2, 3, and 4 are reset.
  4. Outdated approved action payloads are blocked from execution.

---

## 4. Google Services Integration

1. **Google Gemini API:** Fast, high-accuracy structured multimodal document extraction.
2. **Google Cloud Run:** Single lightweight Docker container serving both Express API and static frontend assets.
3. **Gmail API:** Draft generation (`gmail.users.drafts.create`) for supplier clarification. Never auto-sends.
4. **Google Sheets API:** Structured financial and audit record logging.
5. **Google Calendar API:** Payment deadline event reminders with timezones.
6. **Simulated Mode:** Provides completely safe, offline-ready simulation for public hackathon demonstration without consuming paid quotas.
