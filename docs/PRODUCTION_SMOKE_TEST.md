# SoiChi AI — Production Release Smoke Test Report

**Target URL:** [https://soichi.onrender.com/](https://soichi.onrender.com/)  
**Local Codebase:** `D:\code\SoiChi`  
**Evaluation Date:** 2026-10-23  
**QA Lead:** Antigravity Production Release QA Engineer  
**Final Production Verdict:** **NOT READY (ON LIVE DEPLOYMENT)** / **READY FOR DEPLOYMENT (LOCAL REPOSITORY PATCHED)**

---

## 1. Executive Summary

| Test Domain | Result | Key Evidence / Observations |
| :--- | :---: | :--- |
| **1. Public Accessibility** | **PASS** | Initial load: 994ms (warm instance), HTTP 200, 0 JS console errors, 0 failed network requests. Responsive desktop & mobile (375px) layout intact. |
| **2. Golden Demo** | **PASS** | Scenario A: +27.6% price increase and 2,760,000 VND diff confirmed. All 4 Human Verification Gates passed. Simulated mode executed and logged. Scenarios B & C verified. |
| **3. Multi-User Isolation** | **FAIL (BLOCKER)** | **Live Server Blocker**: Deployed instance shares global in-memory state. User B calling `/api/demo/reset` wipes User A's active workflow (returns 404). User B sees User A's documents in `/documents`. |
| **4. Real Gemini Extraction** | **PASS** | Live Gemini extraction verified using a synthetic invoice (Doc # `HD-SYNTHETIC-2026-999`, 11,550,000 VND). Extracted live multimodal data with 100% accuracy, matching all invoice fields. |
| **5. Security & Integrations** | **PASS** | 0 secrets leaked in frontend bundle. Unapproved action execution rejected. Simulated Mode makes 0 external writes. Invalid upload rejected with HTTP 415 JSON error. |
| **6. Production Reliability** | **PASS / CAUTION** | Client nested routes (`/documents`, `/audit-log`, `/integrations`) survive browser reload. Render persistence is ephemeral in-memory. |

---

## 2. Test Execution Details

### 2.1 Public Accessibility & Performance
- **Browser Context:** Chromium / Edge headless incognito session.
- **Initial Load Time:** 994 ms (Server warm; cold start threshold on Render free tier is typically 45–60s).
- **HTTP Status:** `200 OK`.
- **Page Title:** `SoiChi AI — Evidence-Based Spending Intelligence for Vietnamese SMEs`.
- **Console Errors:** `0`.
- **Failed Requests:** `0`.
- **Visual & Layout Verification:**
  - Header branding and taglines rendered correctly in Vietnamese.
  - KPI Metric cards ("Chứng từ đã xử lý", "Chờ người xác minh", "Cảnh báo rủi ro phát hiện", "Nguy cơ chi phí phát sinh") displayed with VND currency.
  - Language switcher toggles VI <-> EN cleanly.
  - Mobile layout (375x667) rendered without layout breaks or horizontal overflow.
- **Screenshots:**
  - `screenshots/1-homepage-desktop.png`
  - `screenshots/1-homepage-mobile.png`

---

### 2.2 Golden Demo (Scenarios A, B, C)
- **Scenario A (ABC Tech Switch X100 Price Increase):**
  - **Gate 1 (Extraction Verification):** Supplier "Công ty Cổ phần Công nghệ ABC Tech", MST `0108998877`, Số chứng từ `BG-2026-0318-ABC`, Tổng tiền 14,036,000 VND. Human verification event logged to audit trail.
  - **Gate 2 (Historical Matching):** Historical reference quote `BG-2025-1049-ABC` cited. Unit price baseline: 500,000 VND vs Current: 638,000 VND. Baseline confirmed.
  - **Gate 3 (Financial Risk Review):** Risk Engine calculated price variance:
    $$\Delta = \frac{638,000 - 500,000}{500,000} = +27.6\%$$
    $$\text{Potential Financial Exposure} = (638,000 - 500,000) \times 20 = 2,760,000\text{ VND}$$
    Both figures matched system output exactly.
  - **Gate 4 (Action Approval):** Three actions generated (Gmail draft to vendor, Google Sheets audit row, Google Calendar deadline). Approved with human actor stamp.
  - **Gate 5 (Simulated Execution):** Actions executed in Simulated Mode with idempotency hashes. Status reached `4/4 Cổng hoàn tất`.
  - **Audit Log Trail:** All 4 gate verifications and simulated execution logged immutably.
- **Scenario B (Packaging Normalization):**
  - Current quotation: 1 thùng 10 ream = 500,000 VND. Historical baseline: 1 ream = 50,000 VND.
  - Normalization engine converted current price to 50,000 VND/ream (0% variance). Risk engine produced 0 false positive alerts.
- **Scenario C (Duplicate Detection):**
  - Evaluated identical invoice number, supplier MST, and issue date.
  - Risk engine flagged `POSSIBLE_DUPLICATE` (CRITICAL severity).
- **Screenshots:**
  - `screenshots/2-scenario-a-gate1.png`
  - `screenshots/2-scenario-a-gate2.png`
  - `screenshots/2-scenario-a-gate3.png`
  - `screenshots/2-scenario-a-gate4.png`
  - `screenshots/2-scenario-a-gate5-complete.png`
  - `screenshots/2-audit-log.png`
  - `screenshots/2-scenario-b-gate2.png`
  - `screenshots/2-scenario-c-duplicate.png`

---

### 2.3 Multi-User Isolation (Critical Blocker)
- **Status on Live Deployment:** **FAIL**
- **Test Procedure:**
  1. Context A (User 1) launched Scenario A (`demo-scenario_a-mvkh4xzt`).
  2. Context B (User 2) navigated to `/documents`. Context B immediately saw User 1's document in their table.
  3. Context B triggered `POST /api/demo/reset`.
  4. Context A attempted to advance Gate 1.
  5. The server returned `HTTP 404: {"error": "Không tìm thấy chứng từ."}`.
- **Root Cause:**
  - In `server/src/repositories/DocumentRepository.ts` and `server/src/services/AuditTrailService.ts`, all workflows and audit events are stored in global in-memory collections (`private workflows = new Map()`, `private logs = []`).
  - Neither the client nor the server partitioned requests by session, tenant, or user token.
  - Resetting the demo purged the entire memory space of the Node.js process, aborting all concurrent demo sessions worldwide.
- **Screenshot:** `screenshots/3-multiuser-collision.png`

---

### 2.4 Real Gemini Multimodal Functionality
- **API Key Configuration:** Verified configured on Render server (`/api/health` reports `status: "CONNECTED"`).
- **Verification Method (Non-Fixture, Synthetic Test):**
  - Generated a brand-new PDF using `pdf-lib`:
    - Supplier: `CONG TY TNHH TIN HOC HA NOI TEST`
    - Tax ID: `0109887766`
    - Document No: `HD-SYNTHETIC-2026-999`
    - Date: `2026-03-22`
    - Line Item: `Ban phim co Keychron K8 Pro Wireless`, SL: 5, Đơn giá: 2,100,000 VND, Thành tiền: 10,500,000 VND, VAT 10%: 1,050,000 VND, Tổng cộng: 11,550,000 VND.
  - Uploaded to live deployment (`doc-e3892788`).
  - Dispatched `POST /api/documents/doc-e3892788/extract` with `{ mode: 'LIVE' }`.
  - **Live Output Received from Server:**
    - `supplierName`: `"CONG TY TNHH TIN HOC HA NOI TEST"`
    - `supplierTaxId`: `"0109887766"`
    - `documentNumber`: `"HD-SYNTHETIC-2026-999"`
    - `totalAmount`: `11550000`
    - Line items: Extracted correctly with unit price 2,100,000 VND.
  - **Verification Verdict:** **PASS**. Live Gemini API extraction is operational on the production deployment.

---

### 2.5 Security and Integrations
- **Secrets Exposure:**
  - Inspected production Vite JavaScript bundles in `/assets/`.
  - No Google API keys (`AIzaSy...`), private service account credentials, or environment secrets are embedded in the client code.
  - The string `"GEMINI_API_KEY"` only appears in a user-facing fallback error message in `DocumentWorkflowPage.tsx`.
- **Action Approval Enforcement:**
  - Attempted to execute an action with `approvalStatus: 'PENDING'`.
  - Server rejected execution:
    ```json
    {
      "ok": false,
      "message": "Action must be explicitly APPROVED by a human reviewer before execution."
    }
    ```
- **Simulated Mode Integrity:**
  - Approved actions executed in Simulated Mode generated synthetic IDs (`simulated-sheet-row-...`) and performed zero external Google Workspace writes.
  - Integrations health status correctly reports `SIMULATED_MODE`.
- **Upload Validation & Error Handling:**
  - Uploading `.exe` binaries returned `HTTP 415 Unsupported Media Type` with Vietnamese error message.
  - Unmatched API routes return structured JSON 404 with timestamp and error code `NOT_FOUND`.
- **Screenshot:** `screenshots/5-integrations-page.png`

---

### 2.6 Production Reliability
- **Nested Route Direct Access & Refresh:**
  - `https://soichi.onrender.com/documents` -> HTTP 200, renders cleanly, survives F5 reload.
  - `https://soichi.onrender.com/audit-log` -> HTTP 200, renders cleanly, survives F5 reload.
  - `https://soichi.onrender.com/integrations` -> HTTP 200, renders cleanly, survives F5 reload.
  - SPA fallback in `server/src/index.ts` correctly directs unknown web routes to `index.html`.
- **Render Limitations & Persistence Architecture:**
  - Render free tier instances spin down after 15 minutes of inactivity (causing cold starts of 45–60s on the next visit).
  - Storage is ephemeral: restarting or redeploying the container clears all stored workflows and uploads in `/uploads`.
  - Multiple horizontal container instances would fail to share workflow state without a backing database (e.g. Firebase Firestore or PostgreSQL).
- **Screenshot:** `screenshots/6-nested-route-refresh.png`

---

## 3. Critical Defects & Required Fixes

### Defect 1: Shared Global In-Memory State Collision (Release Blocker)
- **Severity:** CRITICAL
- **Location:** `server/src/repositories/DocumentRepository.ts`, `server/src/services/AuditTrailService.ts`, `server/src/index.ts`, `client/src/services/api.ts`
- **Impact:** Any user clicking "Reset Demo" destroys all other users' active workflows across the entire application. Multiple simultaneous evaluators see each other's uploaded documents and audit trails.
- **Local Repository Fix Implemented:**
  1. Updated `@soichi/shared` to support optional `sessionId?: string` on `DocumentWorkflowState` and `AuditLogEvent`.
  2. Modified `DocumentRepository` to partition workflows, registered duplicate detection baselines, and clear operations by `sessionId`.
  3. Modified `AuditTrailService` to partition audit trails by `sessionId`.
  4. Added `getSessionId(req)` extraction in `server/src/index.ts` from `x-session-id` header.
  5. Updated `client/src/services/api.ts` to generate and persist a tab-isolated `sessionStorage` session token and attach `x-session-id` to all HTTP requests.
  6. Added regression test `server/tests/multiUserIsolation.test.ts` verifying that User B resetting demo does not erase User A's workflow.
  7. Ran full test suite (54 vitest tests passing) and confirmed monorepo builds cleanly.

---

## 4. Final Verdict

```
========================================================================================
VERDICT: NOT READY (LIVE PRODUCTION DEPLOYMENT)
REASON: Shared in-memory state collision between concurrent users.

VERDICT: PUBLIC DEMO READY (LOCAL CODEBASE)
STATUS: Patched, verified with 54 passing regression tests, ready for git push & deploy.
========================================================================================
```

### Next Steps for Deployment:
1. Review the local session-isolation patch (`git status` / `git diff`).
2. Commit and push the fix to GitHub.
3. Allow Render to build and redeploy the container.
4. Re-run Playwright multi-user isolation test against the updated deployment.
