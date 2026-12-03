# SoiChi PayGuard • Handoff
PayGuard helps small Vietnamese businesses check whether the destination on a payment request matches a previously verified supplier record. It controls an internal review only. It never performs a transfer or validates ownership at a bank.

## Run locally
```sh
npm ci
npm run build
PAYGUARD_ONLY=1 PORT=5000 node server/dist/index.js
```
Open http://localhost:5000/payguard. For local AI live, supply server-side GEMINI_API_KEY and GEMINI_MODEL. On PowerShell, set variables with `$env:PAYGUARD_ONLY='1'` and `$env:PORT='5000'` before the node command. Without a key, sample replay and manual verification work; live intake returns missing evidence rather than simulated AI output. Never use an actual invoice in the public demo.

## Deploy a separate contest service
Build from the PayGuard branch with the existing Dockerfile. Set PAYGUARD_ONLY=1, a selected GEMINI_MODEL, and GEMINI_API_KEY using the host's secret settings. Use its generated HTTPS URL followed by /payguard. Keep one instance for this demo (workspace state is isolated in memory, resets when restarted, and expires after two hours). The same public user can switch between two server-issued demo role tokens to test the flow; this is not enterprise identity or persistent storage. For judge verification use a clean browser, test a new synthetic PDF, then lock the deployment to the exact release commit. Do not link the old DevFest deployment.

## Demonstrate
1. Select **Tài khoản thay đổi**. Compare the account in both columns. The maker records simulated independent verification through the directory.
2. Switch to reviewer, then approve internally. No money is moved. The separate directory update is explicit and logged; skip it for this take.
3. Return to maker and change the amount. Approval disappears and the audit shows the invalidation; reviewers cannot act on stale versions.
4. Open a matching and a conflicting case. Open a new synthetic document in AI live if configured. Download the audit record.

## Earlier work and AI
- Baseline: nkhnam/SoiChi commit 51bec648ab2ca502ff10794baff34a5dee45ab9b (DevFest). Reused: existing workspace, deployment shell, original SoiChi routes when PAYGUARD_ONLY is off, TypeScript/React/Express stack and Gemini dependency. PayGuard domain, UI, review/case APIs, and PayGuard evaluation are separate additions.
- AI: Google Gemini for structured document understanding; ChatGPT for implementation assistance. Model-generated quotes and page references are suggestions for manual verification. Rule engine, not AI, determines workflow status.
- Data: fabricated sample supplier, account IDs, and evaluation cases. No real customer records. Audit is session-local, not a certified record system. The application does not retain uploaded binaries; the provider processes documents when AI live is enabled. Public demo credentials are temporary role tokens for the current session only.
- Dependencies: see package manifests and lockfile; confirm team rights and third-party license notices before submitting. Do not commit API keys.

## Verify before submission
- `npm test` and `npm run build` from the repo root.
- In another terminal, after starting the built server, run `npx playwright install chromium` then `PAYGUARD_URL=http://127.0.0.1:5000 node tests/e2e-payguard.mjs`. Optional: set CHROMIUM_PATH to an installed Chromium executable.
- Structured rule evaluation: `node --import tsx tests/eval-payguard.ts`. The included cases evaluate rule logic, not model extraction or human performance.
- Before submitting, verify Gemini live on a newly created synthetic document against the deployed URL; only then insert the public link in the judge guide. Remove the draft marker.

## Review upgrades
- Conflicting sources: select a source and record the reason without removing the other source. The reviewer cannot approve until the maker logs independent verification, even if the selected source matches the directory.
- Audit detail: material edits record the source and before/after values; account numbers are masked. Formatting-only edits do not cancel a valid decision.
- Queue: filter by cases that need action or are completed. The same browser tab recovers its workspace after refresh while the demo process and session are alive. Uploaded file previews remain browser-local and are lost on refresh. The demo is not persistent across server restarts.

For Gemini Developer API, PayGuard prefers Gemini 3.8 Flash. Its bounded fallback is Gemini 4 Hydrogen where enabled for the same API project; override via GEMINI_FALLBACK_MODEL. The app does not reuse browser logins, and runtime logs record only provider/model reason codes, not invoice content or API keys.
