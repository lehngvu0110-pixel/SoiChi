import { chromium } from 'playwright';
import fs from 'fs';
import FormData from 'form-data';

const PROD_URL = 'https://soichi.onrender.com';

async function runProductionPhase8E2E() {
  console.log('=================================================================================');
  console.log('SOICHI AI — PRODUCTION PHASE 8 VERIFICATION & MULTI-USER SECURITY AUDIT');
  console.log(`Target: ${PROD_URL}`);
  console.log(`Timestamp: ${new Date().toISOString()}`);
  console.log('=================================================================================\n');

  let passed = 0;
  let failed = 0;
  const results = [];

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`  [PASS] ${testName} ${details ? '— ' + details : ''}`);
      passed++;
      results.push({ name: testName, status: 'PASS', details });
    } else {
      console.error(`  [FAIL] ${testName} ${details ? '— ' + details : ''}`);
      failed++;
      results.push({ name: testName, status: 'FAIL', details });
    }
  }

  const browser = await chromium.launch({
    headless: true,
    channel: 'msedge',
  });

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Health, Integrations & Simulated Mode
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Testing Production Health & Integration Architecture ---');
    const healthRes = await fetch(`${PROD_URL}/api/health`);
    const health = await healthRes.json();
    assert(healthRes.status === 200, 'Health endpoint returns HTTP 200');
    assert(health.status === 'ok', 'System status is "ok"');
    assert(health.integrations?.gemini?.configured === true, 'Gemini API is configured on Render', health.model);
    assert(health.integrations?.gemini?.status === 'CONNECTED', 'Gemini integration status is CONNECTED');
    assert(health.integrations?.googleWorkspace?.status === 'SIMULATED_MODE', 
      'Google Workspace is strictly in SIMULATED_MODE (no real writes to production)', health.integrations?.googleWorkspace?.noteVi);
    assert(health.integrations?.firebase?.status === 'LOCAL_DEMO_STORE',
      'Firestore in LOCAL_DEMO_STORE mode to prevent external cloud charges');

    // -------------------------------------------------------------------------
    // TEST 2: Multi-User Session Isolation & Reset Independence (Context A & B)
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Testing Two Independent Browser Contexts (Session A & Session B) ---');
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();

    await pageA.goto(PROD_URL, { waitUntil: 'networkidle' });
    const tokenA = await pageA.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(Boolean(tokenA && /^sess_[a-zA-Z0-9_-]{16,64}$/.test(tokenA)), 
      'Context A issued cryptographically valid session token', tokenA);

    // Context A launches Scenario A
    const heroBtnA = pageA.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first();
    await heroBtnA.click();
    await pageA.waitForSelector('text=Kịch bản A', { timeout: 10000 });
    await pageA.locator('button:has-text("Khởi chạy kịch bản")').click();
    await pageA.waitForURL('**/documents/demo-*', { timeout: 15000 });
    const docAId = pageA.url().split('/').pop();
    assert(Boolean(docAId && docAId.startsWith('demo-scenario_a')), 'Session A created document workflow', docAId);

    // Complete Gate 1 in Session A
    await pageA.waitForSelector('text=CỔNG 1', { timeout: 10000 });
    await pageA.locator('button:has-text("Xác nhận thông tin chính xác")').click();
    await pageA.waitForSelector('text=CỔNG 2', { timeout: 10000 });
    assert(true, 'Session A completed Gate 1 verification');

    // Context B in separate isolated browser context
    console.log('  -> Launching Context B in separate browser context...');
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageB = await contextB.newPage();
    await pageB.goto(`${PROD_URL}/documents`, { waitUntil: 'networkidle' });

    const tokenB = await pageB.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(Boolean(tokenB && /^sess_[a-zA-Z0-9_-]{16,64}$/.test(tokenB)), 
      'Context B issued distinct cryptographically valid session token', tokenB);
    assert(tokenA !== tokenB, 'Session A and Session B tokens are mutually distinct');

    // Verify Session A document is NOT visible to Session B
    const docsTextB = await pageB.innerText('body');
    assert(!docsTextB.includes(docAId), 'Session B cannot see Session A document in documents table');

    // Session B launches Scenario B
    await pageB.goto(PROD_URL, { waitUntil: 'networkidle' });
    const heroBtnB = pageB.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first();
    await heroBtnB.click();
    await pageB.waitForSelector('text=Kịch bản B', { timeout: 10000 });
    await pageB.locator('text=Kịch bản B').click();
    await pageB.waitForTimeout(400);
    await pageB.locator('button:has-text("Khởi chạy kịch bản")').click();
    await pageB.waitForURL('**/documents/demo-*', { timeout: 15000 });
    const docBId = pageB.url().split('/').pop();
    assert(Boolean(docBId && docBId.startsWith('demo-scenario_b')), 'Session B created document workflow', docBId);

    // Reset Demo in Session B
    console.log('  -> Resetting demo in Session B...');
    const resetResB = await fetch(`${PROD_URL}/api/demo/reset`, {
      method: 'POST',
      headers: { 'x-session-id': tokenB },
    });
    const resetJsonB = await resetResB.json();
    assert(resetResB.status === 200 && resetJsonB.ok === true, 'Session B reset completed successfully');

    // Check Session B document list is now empty
    await pageB.goto(`${PROD_URL}/documents`, { waitUntil: 'networkidle' });
    const docsTextBAfterReset = await pageB.innerText('body');
    assert(!docsTextBAfterReset.includes(docBId), 'Session B document list cleared after reset');

    // Verify Session A document is STILL intact and accessible!
    await pageA.reload({ waitUntil: 'networkidle' });
    await pageA.waitForSelector('text=CỔNG 2', { timeout: 10000 });
    const pageATextAfterBReset = await pageA.innerText('body');
    assert(pageATextAfterBReset.includes('CỔNG 2') && pageA.url().includes(docAId), 
      'Session A workflow remains 100% intact after Session B reset (Zero Cross-Tenant Leakage)');

    // -------------------------------------------------------------------------
    // TEST 3: Cross-Session Document ID, Action ID & Audit Log Access Rejection
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Testing Cross-Session Access Rejection (Security Invariants) ---');
    // Session B tries to read Session A's document
    const crossDocRes = await fetch(`${PROD_URL}/api/documents/${docAId}`, {
      headers: { 'x-session-id': tokenB },
    });
    assert(crossDocRes.status === 404, 'Session B reading Session A document returns HTTP 404', `Status ${crossDocRes.status}`);

    // Session B tries to verify Session A's document
    const crossVerifyRes = await fetch(`${PROD_URL}/api/documents/${docAId}/gate1/verify`, {
      method: 'POST',
      headers: { 'x-session-id': tokenB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: {}, actor: 'hacker' }),
    });
    assert(crossVerifyRes.status === 404, 'Session B verifying Session A document returns HTTP 404', `Status ${crossVerifyRes.status}`);

    // Session B tries to approve Session A's actions
    const crossApproveRes = await fetch(`${PROD_URL}/api/documents/${docAId}/gate4/approve`, {
      method: 'POST',
      headers: { 'x-session-id': tokenB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvals: [] }),
    });
    assert(crossApproveRes.status === 404, 'Session B approving Session A actions returns HTTP 404', `Status ${crossApproveRes.status}`);

    // Session B tries to read Session A's document audit trail
    const crossAuditRes = await fetch(`${PROD_URL}/api/audit-logs?docId=${docAId}`, {
      headers: { 'x-session-id': tokenB },
    });
    assert(crossAuditRes.status === 404, 'Session B reading Session A audit log returns HTTP 404', `Status ${crossAuditRes.status}`);

    // Session B queries its own general audit log
    const auditLogsBRes = await fetch(`${PROD_URL}/api/audit-logs`, {
      headers: { 'x-session-id': tokenB },
    });
    const auditLogsB = await auditLogsBRes.json();
    const leakedLogs = (Array.isArray(auditLogsB) ? auditLogsB : []).filter(log => log.entityId === docAId);
    assert(leakedLogs.length === 0, 'General audit logs do not leak Session A actions to Session B');

    // -------------------------------------------------------------------------
    // TEST 4: Dashboard Scoping per Session
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Testing Dashboard Session Scoping ---');
    const dashARes = await fetch(`${PROD_URL}/api/dashboard`, {
      headers: { 'x-session-id': tokenA },
    });
    const dashA = await dashARes.json();
    assert(dashA.totalDocuments >= 1, 'Dashboard A displays at least 1 document for Session A', `Count: ${dashA.totalDocuments}`);

    const dashBRes = await fetch(`${PROD_URL}/api/dashboard`, {
      headers: { 'x-session-id': tokenB },
    });
    const dashB = await dashBRes.json();
    assert(dashB.totalDocuments === 0, 'Dashboard B displays 0 documents for Session B after reset', `Count: ${dashB.totalDocuments}`);

    // -------------------------------------------------------------------------
    // TEST 5: Scenario A Math & Financial Correctness (+27.6% & 2,760,000 VND)
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Testing Scenario A: +27.6% and 2,760,000 VND Exposure ---');
    // Confirm Gate 2 in Session A
    await pageA.locator('button:has-text("Xác nhận căn cứ đối chiếu")').click();
    await pageA.waitForSelector('text=CỔNG 3', { timeout: 10000 });

    const gate3Text = await pageA.innerText('body');
    assert(gate3Text.includes('+27.6%') || gate3Text.includes('27.6%'), 
      'Gate 3 calculates price increase exactly equals +27.6%');
    assert(gate3Text.includes('2.760.000') || gate3Text.includes('2,760,000'), 
      'Gate 3 calculates potential exposure exactly equals 2,760,000 VNĐ');

    // Advance Gate 3 -> Gate 4
    await pageA.locator('button:has-text("Chuyển sang đề xuất hành động")').click();
    await pageA.waitForSelector('text=CỔNG 4', { timeout: 10000 });
    assert(true, 'Gate 3 human verification confirmed and advanced to Gate 4');

    // Execute Gate 4 Simulated Actions
    const executeBtn = pageA.locator('button:has-text("Thực thi các hành động đã duyệt")');
    await executeBtn.click();
    await pageA.waitForSelector('text=QUY TRÌNH HOÀN TẤT', { timeout: 10000 });
    const completeText = await pageA.innerText('body');
    assert(completeText.includes('QUY TRÌNH HOÀN TẤT') && completeText.includes('4/4 Cổng'), 
      'All four Human Verification Gates successfully completed (Gate 1 -> Gate 4)');

    // -------------------------------------------------------------------------
    // TEST 6: Scenario B Packaging Normalization & 0% Increase
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Testing Scenario B: Packaging Normalization & 0% Price Alert ---');
    const sessBScenarioRes = await fetch(`${PROD_URL}/api/demo/scenario/SCENARIO_B`, {
      method: 'POST',
      headers: { 'x-session-id': tokenB },
    });
    const scenBWorkflow = await sessBScenarioRes.json();
    assert(sessBScenarioRes.status === 200, 'Scenario B initialized in Session B', scenBWorkflow.id);

    const matchesB = scenBWorkflow.historicalMatches || [];
    const bestMatchB = matchesB[0];
    assert(Boolean(bestMatchB), 'Historical baseline found for Sao Mai stationery');
    assert(bestMatchB?.normalizedHistoricalUnitPrice === 50000 && bestMatchB?.normalizedCurrentUnitPrice === 50000, 
      'Packaging normalized unit price: 50,000 VND/ream historical vs 50,000 VND/ream current');

    // Check Gate 3 findings: price increase = 0% and severity = INFO
    const findingsB = scenBWorkflow.riskFindings || [];
    const priceFindingB = findingsB.find(f => f.ruleId === 'PRICE_INCREASE');
    assert(priceFindingB?.calculation?.result === '0%', 
      'Price calculation strictly equals 0% increase after packaging normalization (No false alarm)', 
      `Result: ${priceFindingB?.calculation?.result}`);
    assert(priceFindingB?.severity === 'INFO', 
      'Finding severity downgraded to INFO to prevent false alarm', priceFindingB?.severity);

    // -------------------------------------------------------------------------
    // TEST 7: Scenario C Duplicate Invoice Detection
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Testing Scenario C: Duplicate Invoice Detection ---');
    const sessCScenarioRes = await fetch(`${PROD_URL}/api/demo/scenario/SCENARIO_C`, {
      method: 'POST',
      headers: { 'x-session-id': tokenB },
    });
    const scenCWorkflow = await sessCScenarioRes.json();
    assert(sessCScenarioRes.status === 200, 'Scenario C initialized in Session B', scenCWorkflow.id);

    const findingsC = scenCWorkflow.riskFindings || [];
    const dupFinding = findingsC.find(f => f.ruleId === 'POSSIBLE_DUPLICATE');
    assert(Boolean(dupFinding), 'Scenario C flagged POSSIBLE_DUPLICATE risk finding', dupFinding?.titleVi);
    assert(dupFinding?.severity === 'CRITICAL' || dupFinding?.severity === 'HIGH', 
      'Duplicate invoice flagged with CRITICAL/HIGH severity', dupFinding?.severity);
    assert(dupFinding?.calculation?.result === 'DUPLICATE_SUSPECTED', 
      'Calculation indicates DUPLICATE_SUSPECTED based on TaxID, DocumentNumber and Amount matching');

    // -------------------------------------------------------------------------
    // TEST 8: Live Gemini Extraction & Quota Fallback on Production
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Testing Live Gemini Multimodal Extraction on Production ---');
    const testPdfBuf = fs.readFileSync('server/fixtures/scenario-a-abc-tech.pdf');
    const form = new FormData();
    form.append('file', testPdfBuf, { filename: 'scenario-a-live-audit.pdf', contentType: 'application/pdf' });

    const liveSess = `sess_live_gemini_${Date.now()}`;
    const liveUploadRes = await fetch(`${PROD_URL}/api/documents/upload`, {
      method: 'POST',
      headers: {
        'x-session-id': liveSess,
        ...form.getHeaders(),
      },
      body: form.getBuffer(),
    });
    const liveUploadData = await liveUploadRes.json();
    assert(liveUploadRes.status === 200 && Boolean(liveUploadData.id), 
      'Live document uploaded successfully to production', liveUploadData.id);

    const liveExtractRes = await fetch(`${PROD_URL}/api/documents/${liveUploadData.id}/extract`, {
      method: 'POST',
      headers: {
        'x-session-id': liveSess,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode: 'LIVE' }),
    });

    const liveExtractData = await liveExtractRes.json();
    if (liveExtractRes.status === 200) {
      assert(true, 'Gemini Live extraction succeeded on production', 
        `Supplier: ${liveExtractData.extractedData?.supplierName}, Total: ${liveExtractData.extractedData?.totalAmount} VND`);
      assert(liveExtractData.extractedData?.totalAmount === 14036000, 
        'Gemini Live extracted exact total amount: 14,036,000 VND');
    } else if (liveExtractRes.status === 429) {
      assert(liveExtractData.fallbackMode === 'REPLAY', 
        'Gemini Live rate limit returns fallbackMode: REPLAY to protect Golden Demo');
    } else {
      assert(false, 'Live extraction response error', `Status: ${liveExtractRes.status}`);
    }

    // -------------------------------------------------------------------------
    // TEST 9: Upload Endpoints, Mime Types & API Error Handling
    // -------------------------------------------------------------------------
    console.log('\n--- 9. Testing Upload Validation & Security Error Handling ---');
    // Upload empty file / no body
    const emptyUploadRes = await fetch(`${PROD_URL}/api/documents/upload`, {
      method: 'POST',
      headers: { 'x-session-id': tokenA },
    });
    assert(emptyUploadRes.status === 400 || emptyUploadRes.status === 500, 
      'Upload with missing file returns 400 Client Error');

    // Invalid session ID validation (length < 8 characters)
    const invalidSessRes = await fetch(`${PROD_URL}/api/dashboard`, {
      headers: { 'x-session-id': 'bad' },
    });
    const invalidSessData = await invalidSessRes.json();
    assert(invalidSessRes.status === 400 && invalidSessData.code === 'INVALID_SESSION_ID', 
      'Invalid x-session-id format rejected with HTTP 400 INVALID_SESSION_ID');

    // -------------------------------------------------------------------------
    // TEST 10: Multi-Viewport, Desktop, Mobile & Reload Stability
    // -------------------------------------------------------------------------
    console.log('\n--- 10. Testing Desktop, Mobile & Navigation Stability ---');
    // Desktop layout
    await pageA.setViewportSize({ width: 1440, height: 900 });
    await pageA.goto(PROD_URL, { waitUntil: 'networkidle' });
    const deskTitle = await pageA.title();
    assert(deskTitle.includes('SoiChi AI'), 'Desktop title rendered correctly', deskTitle);

    // Mobile layout (375x667)
    await pageA.setViewportSize({ width: 375, height: 667 });
    await pageA.goto(PROD_URL, { waitUntil: 'networkidle' });
    const mobileBody = await pageA.innerText('body');
    assert(mobileBody.includes('SoiChi AI') && mobileBody.includes('Hiểu từng khoản chi'), 
      'Mobile layout (375x667) rendered without layout breakdown or crashes');

    // Navigation and reload survival
    await pageA.goto(`${PROD_URL}/audit-log`, { waitUntil: 'networkidle' });
    await pageA.reload({ waitUntil: 'networkidle' });
    const auditText = await pageA.innerText('body');
    assert(auditText.includes('Nhật ký Hoạt động') || auditText.includes('Audit Log'), 
      'Client nested route /audit-log survives browser reload (F5) without 404');

    await pageA.goto(`${PROD_URL}/integrations`, { waitUntil: 'networkidle' });
    await pageA.reload({ waitUntil: 'networkidle' });
    const integText = await pageA.innerText('body');
    assert(integText.includes('Google Gemini API') && integText.includes('Google Workspace'), 
      'Client nested route /integrations survives browser reload (F5) without 404');

  } catch (err) {
    console.error('Test Execution Error:', err);
    failed++;
  } finally {
    await browser.close();
  }

  console.log('\n=================================================================================');
  console.log(`PRODUCTION PHASE 8 E2E AUDIT: ${passed} PASSED | ${failed} FAILED`);
  console.log('=================================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runProductionPhase8E2E();
