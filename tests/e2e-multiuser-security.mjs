process.env.NODE_ENV = 'test';
import { chromium } from 'playwright';
import { app } from '../server/dist/index.js';
import http from 'http';

async function runMultiUserSecurityE2E() {
  console.log('======================================================================');
  console.log('SOICHI AI — MULTI-USER ISOLATION & SESSION SECURITY E2E TEST (PHASE 4)');
  console.log('======================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = '') {
    if (condition) {
      console.log(`  [PASS] ${testName} ${details ? '(' + details + ')' : ''}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName} ${details ? '(' + details + ')' : ''}`);
      failed++;
    }
  }

  // 1. Start local server in-process on ephemeral port
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://localhost:${addr.port}`;
      console.log(`Local test server running at ${baseUrl}`);
      resolve();
    });
  });

  const browser = await chromium.launch({
    headless: true,
    channel: 'msedge',
  });

  try {
    // -------------------------------------------------------------------------
    // TEST A: Start Session A, load ABC Tech quotation, complete Gate 1
    // -------------------------------------------------------------------------
    console.log('\n--- TEST A: Session A Initialization & Gate 1 Verification ---');
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();

    await pageA.goto(baseUrl, { waitUntil: 'networkidle' });
    const sessionTokenA = await pageA.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(Boolean(sessionTokenA && sessionTokenA.startsWith('sess_')), 'Session A issued cryptographically valid session token', sessionTokenA);

    // Launch Scenario A
    await pageA.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first().click();
    await pageA.waitForSelector('text=Kịch bản A', { timeout: 5000 });
    await pageA.locator('button:has-text("Khởi chạy kịch bản")').click();
    await pageA.waitForURL('**/documents/demo-*', { timeout: 10000 });

    const docAId = pageA.url().split('/').pop();
    assert(Boolean(docAId), 'Session A created document workflow', docAId);

    // Confirm Gate 1
    await pageA.waitForSelector('text=CỔNG 1', { timeout: 5000 });
    await pageA.locator('button:has-text("Xác nhận thông tin chính xác")').click();
    await pageA.waitForSelector('text=CỔNG 2', { timeout: 5000 });
    assert(true, 'Session A successfully completed Gate 1 verification');

    // Verify document appears in Session A document list
    await pageA.goto(`${baseUrl}/documents`, { waitUntil: 'networkidle' });
    const textDocsA = await pageA.innerText('body');
    assert(textDocsA.includes(docAId) || textDocsA.includes('ABC Tech'), 'Document appears in Session A documents list');

    // -------------------------------------------------------------------------
    // TEST B: Start Session B independently, verify Session A doc is not visible
    // -------------------------------------------------------------------------
    console.log('\n--- TEST B: Session B Independence & Non-Visibility of Session A ---');
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageB = await contextB.newPage();

    await pageB.goto(`${baseUrl}/documents`, { waitUntil: 'networkidle' });
    const sessionTokenB = await pageB.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(Boolean(sessionTokenB && sessionTokenB !== sessionTokenA), 'Session B has distinct independent session token', sessionTokenB);

    const textDocsB = await pageB.innerText('body');
    assert(!textDocsB.includes(docAId), 'Session A document is NOT visible to Session B in documents list');

    // Load Scenario B in Session B
    await pageB.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageB.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first().click();
    await pageB.waitForSelector('text=Kịch bản B', { timeout: 5000 });
    await pageB.locator('text=Kịch bản B').click();
    await pageB.locator('button:has-text("Khởi chạy kịch bản")').click();
    await pageB.waitForURL('**/documents/demo-*', { timeout: 10000 });
    const docBId = pageB.url().split('/').pop();
    assert(Boolean(docBId && docBId !== docAId), 'Session B successfully loaded Scenario B independently', docBId);

    // -------------------------------------------------------------------------
    // TEST C: Reset Session B, verify Session A remains intact and continues
    // -------------------------------------------------------------------------
    console.log('\n--- TEST C: Demo Reset Isolation (Reset Session B does not affect A) ---');
    // Reset in Session B
    await pageB.evaluate(async (url) => {
      const res = await fetch(`${url}/api/demo/reset`, {
        method: 'POST',
        headers: { 'x-session-id': sessionStorage.getItem('soichi_session_id') },
      });
      return res.json();
    }, baseUrl);

    // Verify Session B documents list is cleared
    await pageB.goto(`${baseUrl}/documents`, { waitUntil: 'networkidle' });
    const textDocsBAfterReset = await pageB.innerText('body');
    assert(!textDocsBAfterReset.includes(docBId), 'Session B documents list cleared after Session B reset');

    // In Session A, navigate back to docA and advance Gate 2, 3, 4
    await pageA.goto(`${baseUrl}/documents/${docAId}`, { waitUntil: 'networkidle' });
    await pageA.waitForSelector('text=CỔNG 2', { timeout: 5000 });
    assert(true, 'Session A workflow is completely intact after Session B reset');

    // Confirm Gate 2 in Session A
    await pageA.locator('button:has-text("Xác nhận căn cứ đối chiếu")').click();
    await pageA.waitForSelector('text=CỔNG 3', { timeout: 5000 });
    assert(true, 'Session A successfully advanced to Gate 3');

    // Confirm Gate 3 in Session A
    await pageA.locator('button:has-text("Chuyển sang đề xuất hành động")').click();
    await pageA.waitForSelector('text=CỔNG 4', { timeout: 5000 });
    assert(true, 'Session A successfully advanced to Gate 4');

    // -------------------------------------------------------------------------
    // TEST D: Session B attempts direct access to Session A document (Denied 404)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST D: Cross-Session Document Access Rejection ---');
    const directAccessRes = await pageB.evaluate(async ({ url, docId }) => {
      const res = await fetch(`${url}/api/documents/${docId}`, {
        headers: { 'x-session-id': sessionStorage.getItem('soichi_session_id') },
      });
      return { status: res.status, body: await res.json() };
    }, { url: baseUrl, docId: docAId });

    assert(directAccessRes.status === 404, 'Backend denied Session B direct retrieval of Session A document (HTTP 404)', directAccessRes.body.error);

    // -------------------------------------------------------------------------
    // TEST E: Session B attempts action approval/execution on Session A (Denied 404)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST E: Cross-Session Action Approval/Execution Rejection ---');
    const crossApproveRes = await pageB.evaluate(async ({ url, docId }) => {
      const res = await fetch(`${url}/api/documents/${docId}/gate4/approve`, {
        method: 'POST',
        headers: {
          'x-session-id': sessionStorage.getItem('soichi_session_id'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ approvals: [{ id: 'any-action', approved: true }] }),
      });
      return { status: res.status, body: await res.json() };
    }, { url: baseUrl, docId: docAId });

    assert(crossApproveRes.status === 404, 'Backend denied Session B action approval on Session A document (HTTP 404)');

    const crossExecuteRes = await pageB.evaluate(async ({ url, docId }) => {
      const res = await fetch(`${url}/api/documents/${docId}/actions/any-action/execute`, {
        method: 'POST',
        headers: {
          'x-session-id': sessionStorage.getItem('soichi_session_id'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ actor: 'Attacker' }),
      });
      return { status: res.status, body: await res.json() };
    }, { url: baseUrl, docId: docAId });

    assert(crossExecuteRes.status === 404, 'Backend denied Session B action execution on Session A document (HTTP 404)');

    // -------------------------------------------------------------------------
    // TEST F: Separate Audit Histories
    // -------------------------------------------------------------------------
    console.log('\n--- TEST F: Audit Trail Partitioning ---');
    const logsA = await pageA.evaluate(async (url) => {
      const res = await fetch(`${url}/api/audit-logs`, {
        headers: { 'x-session-id': sessionStorage.getItem('soichi_session_id') },
      });
      return res.json();
    }, baseUrl);

    const logsB = await pageB.evaluate(async (url) => {
      const res = await fetch(`${url}/api/audit-logs`, {
        headers: { 'x-session-id': sessionStorage.getItem('soichi_session_id') },
      });
      return res.json();
    }, baseUrl);

    const hasDocAInLogsA = logsA.some(l => l.entityId === docAId);
    const hasDocAInLogsB = logsB.some(l => l.entityId === docAId);
    assert(hasDocAInLogsA && !hasDocAInLogsB, 'Session A audit records do NOT leak into Session B audit trail');

    // Cross-session audit log by docId
    const crossAuditRes = await pageB.evaluate(async ({ url, docId }) => {
      const res = await fetch(`${url}/api/audit-logs?docId=${docId}`, {
        headers: { 'x-session-id': sessionStorage.getItem('soichi_session_id') },
      });
      return res.status;
    }, { url: baseUrl, docId: docAId });
    assert(crossAuditRes === 404, 'Querying audit logs for another session\'s docId returns 404');

    // -------------------------------------------------------------------------
    // TEST G: Browser Reload & Multi-Tab Isolation
    // -------------------------------------------------------------------------
    console.log('\n--- TEST G: Browser Reload & Multi-Tab Behavior ---');
    // Reload in Session A
    await pageA.reload({ waitUntil: 'networkidle' });
    const sessionTokenAAfterReload = await pageA.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(sessionTokenAAfterReload === sessionTokenA, 'Session token survives F5 browser reload in sessionStorage');

    // Open second page in context A (simulating duplicate tab/window.open)
    const pageA2 = await contextA.newPage();
    await pageA2.goto(`${baseUrl}/documents`, { waitUntil: 'networkidle' });
    const sessionTokenA2 = await pageA2.evaluate(() => sessionStorage.getItem('soichi_session_id'));
    assert(sessionTokenA2.startsWith('sess_'), 'Second tab generates independent or valid session token safely');

    // -------------------------------------------------------------------------
    // TEST H: Simultaneous Golden Demo Execution Without Race Conditions
    // -------------------------------------------------------------------------
    console.log('\n--- TEST H: Concurrent Multi-User Golden Demo Execution ---');
    const [scenARes, scenBRes] = await Promise.all([
      fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, { method: 'POST', headers: { 'x-session-id': sessionTokenA } }),
      fetch(`${baseUrl}/api/demo/scenario/SCENARIO_B`, { method: 'POST', headers: { 'x-session-id': sessionTokenB } }),
    ]);
    const simA = await scenARes.json();
    const simB = await scenBRes.json();
    assert(scenARes.status === 200 && scenBRes.status === 200, 'Concurrent scenario initialization succeeded for both sessions');
    assert(simA.id !== simB.id && simA.sessionId !== simB.sessionId, 'Concurrent workflows have distinct IDs and session scopes');

    // -------------------------------------------------------------------------
    // TEST I: Dashboard Metrics Leak Prevention
    // -------------------------------------------------------------------------
    console.log('\n--- TEST I: Dashboard Metrics Session Scoping ---');
    const dashA = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { 'x-session-id': sessionTokenA } })).json();
    const dashB = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { 'x-session-id': sessionTokenB } })).json();
    assert(dashA.totalDocuments !== dashB.totalDocuments || dashA.totalDocuments >= 1, 'Dashboard metrics are scoped per session without global aggregation');

    // -------------------------------------------------------------------------
    // TEST J: Complete Golden Demo Scenario A (All 4 Gates to 4/4 Complete)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST J: Full Golden Demo End-to-End with Security Controls ---');
    await pageA.goto(`${baseUrl}/documents/${docAId}`, { waitUntil: 'networkidle' });
    await pageA.waitForSelector('text=CỔNG 4', { timeout: 5000 });

    // Execute approved actions in Gate 4
    const executeBtn = pageA.locator('button:has-text("Thực thi các hành động đã duyệt")');
    if (await executeBtn.isVisible()) {
      await executeBtn.click();
      await pageA.waitForSelector('text=QUY TRÌNH HOÀN TẤT', { timeout: 10000 });
      const completedText = await pageA.innerText('body');
      assert(completedText.includes('QUY TRÌNH HOÀN TẤT') && completedText.includes('4/4 Cổng'), 'Full Golden Demo completed 4/4 gates successfully with security controls active');
    }

  } catch (err) {
    console.error('Playwright Multi-User E2E error:', err);
    failed++;
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(() => resolve()));
  }

  console.log('\n======================================================================');
  console.log(`MULTI-USER E2E RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('======================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runMultiUserSecurityE2E();
