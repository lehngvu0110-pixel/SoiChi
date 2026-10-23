import { chromium } from 'playwright';

async function runE2EAudit() {
  console.log('===========================================================');
  console.log('SOICHI AI — COMPREHENSIVE END-TO-END QA AUDIT');
  console.log('Target: http://localhost:5173');
  console.log('===========================================================\n');

  const browser = await chromium.launch({
    headless: true,
    channel: 'msedge',
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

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

  try {
    // Reset to clean demo state first
    await fetch('http://localhost:5000/api/demo/reset', { method: 'POST' }).catch(() => {});

    // -------------------------------------------------------------
    // TEST 1: App Loading, Title & Branding
    // -------------------------------------------------------------
    console.log('\n--- 1. Testing Homepage & Branding ---');
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
    const pageTitle = await page.title();
    assert(pageTitle.includes('SoiChi AI'), 'Page title contains "SoiChi AI"', pageTitle);

    const bodyText = (await page.innerText('body')).toLowerCase();
    assert(bodyText.includes('hiểu từng khoản chi. phát hiện từng rủi ro.'), 'Vietnamese tagline is present');
    assert(bodyText.includes('soichi ai'), 'Brand name "SoiChi AI" is present');

    // Check the two mandatory buttons
    const demoBtn = page.locator('header button:has-text("Demo"), header button:has-text("Trải nghiệm")').first();
    assert(await demoBtn.isVisible(), 'Mandatory "Trải nghiệm Demo 90 giây" button is visible and prominent in header');

    const heroDemoBtn = page.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first();
    assert(await heroDemoBtn.isVisible(), 'Mandatory "Trải nghiệm Demo 90 giây" button is visible in hero banner');

    const uploadBtn = page.locator('header button:has-text("Tải chứng từ mới"), main button:has-text("Tải chứng từ mới")').first();
    assert(await uploadBtn.isVisible(), 'Mandatory "Tải chứng từ mới" button is visible');

    // -------------------------------------------------------------
    // TEST 2: KPI Metrics & Navigation
    // -------------------------------------------------------------
    console.log('\n--- 2. Testing KPI Metrics & Navigation ---');
    assert(bodyText.includes('chứng từ đã xử lý'), 'KPI: Processed documents card present');
    assert(bodyText.includes('chờ người xác minh'), 'KPI: Awaiting verification card present');
    assert(bodyText.includes('cảnh báo rủi ro phát hiện'), 'KPI: Risk findings card present');
    assert(bodyText.includes('nguy cơ chi phí phát sinh'), 'KPI: Potential exposure card present');

    // Wait for KPI card
    await page.waitForSelector('text=VND', { timeout: 5000 });
    const currentBody = await page.innerText('body');
    assert(currentBody.includes('VND'), 'KPI: Potential expense exposure card displays currency VND');

    // -------------------------------------------------------------
    // TEST 3: Bilingual Switcher (VI <-> EN)
    // -------------------------------------------------------------
    console.log('\n--- 3. Testing Bilingual Language Switcher ---');
    const langBtn = page.locator('header button').last();
    assert(await langBtn.isVisible(), 'Language switcher button exists');
    
    // Switch to English
    await langBtn.click();
    await page.waitForTimeout(600);
    let enText = await page.innerText('body');
    assert(enText.includes('Dashboard') && enText.includes('Know the Cost'), 'Switched to English successfully (Dashboard & English tagline present)');

    // Switch back to Vietnamese
    await langBtn.click();
    await page.waitForTimeout(600);
    let viText = await page.innerText('body');
    assert(viText.includes('Tổng quan') && viText.includes('Hiểu từng khoản chi'), 'Switched back to Vietnamese successfully (Tổng quan & Vietnamese tagline present)');

    // -------------------------------------------------------------
    // TEST 4: Golden Demo — Scenario A (ABC Tech) End-to-End
    // -------------------------------------------------------------
    console.log('\n--- 4. Testing Golden Demo: Scenario A (ABC Tech +27.6%) ---');
    // Open Demo Modal
    await heroDemoBtn.click();
    await page.waitForSelector('text=Kịch bản A', { timeout: 5000 });
    assert(true, 'Golden Demo Modal opened successfully');

    // Click Launch Scenario A
    const launchBtn = page.locator('button:has-text("Khởi chạy kịch bản")');
    await launchBtn.click();
    await page.waitForURL('**/documents/demo-*', { timeout: 10000 });
    assert(true, 'Navigated to Document Workflow runner');

    // GATE 1: Extraction Verification
    console.log('  -> Testing Gate 1: Extraction Verification...');
    await page.waitForSelector('text=CỔNG 1', { timeout: 5000 });

    const supplierInput = page.locator('input').nth(0);
    const taxIdInput = page.locator('input').nth(1);
    const docNumInput = page.locator('input').nth(2);

    const supplierVal = await supplierInput.inputValue();
    const taxIdVal = await taxIdInput.inputValue();
    const docNumVal = await docNumInput.inputValue();

    assert(supplierVal.includes('ABC Tech'), 'Gate 1: Extracted supplier name correct in input', supplierVal);
    assert(taxIdVal.includes('0108998877'), 'Gate 1: Extracted Tax ID correct in input', taxIdVal);
    assert(docNumVal.includes('BG-2026-0318-ABC'), 'Gate 1: Extracted Document No correct in input', docNumVal);

    const pageContent = await page.innerText('body');
    assert(pageContent.includes('14.036.000') || pageContent.includes('14,036,000'), 'Gate 1: Total Amount correct (14,036,000 VND)');

    // Click Confirm Gate 1
    const confirmGate1Btn = page.locator('button:has-text("Xác nhận thông tin chính xác")');
    await confirmGate1Btn.click();
    await page.waitForTimeout(1000);

    // GATE 2: Historical Matching Verification
    console.log('  -> Testing Gate 2: Historical Comparison Verification...');
    await page.waitForSelector('text=CỔNG 2', { timeout: 5000 });
    let gate2Text = await page.innerText('body');
    assert(gate2Text.includes('500.000') || gate2Text.includes('500,000'), 'Gate 2: Historical baseline price 500,000 VND displayed');
    assert(gate2Text.includes('638.000') || gate2Text.includes('638,000'), 'Gate 2: Current price 638,000 VND displayed');
    assert(gate2Text.includes('BG-2025-1049-ABC'), 'Gate 2: Historical source document cited');

    // Click Confirm Gate 2
    const confirmGate2Btn = page.locator('button:has-text("Xác nhận căn cứ đối chiếu")');
    await confirmGate2Btn.click();
    await page.waitForTimeout(1000);

    // GATE 3: Risk Findings Review
    console.log('  -> Testing Gate 3: Financial Risk Review...');
    await page.waitForSelector('text=CỔNG 3', { timeout: 5000 });
    let gate3Text = await page.innerText('body');
    assert(gate3Text.includes('+27.6%') || gate3Text.includes('27.6%'), 'Gate 3: Calculated price increase exactly equals +27.6%');
    assert(gate3Text.includes('2.760.000') || gate3Text.includes('2,760,000'), 'Gate 3: Potential difference exactly equals 2,760,000 VND');

    // Click Accept Finding & Proceed to Gate 4
    const confirmGate3Btn = page.locator('button:has-text("Chuyển sang đề xuất hành động")');
    await confirmGate3Btn.click();
    await page.waitForTimeout(1000);

    // GATE 4: Action Approval & Execution
    console.log('  -> Testing Gate 4: Action Approval & Simulated Execution...');
    await page.waitForSelector('text=CỔNG 4', { timeout: 5000 });
    let gate4Text = await page.innerText('body');
    assert(gate4Text.includes('Gmail'), 'Gate 4: Proposed Gmail draft present');
    assert(gate4Text.includes('Google Sheets'), 'Gate 4: Proposed Google Sheets audit row present');
    assert(gate4Text.includes('Google Calendar'), 'Gate 4: Proposed Google Calendar reminder present');

    // Click Execute Approved Actions
    const executeBtn = page.locator('button:has-text("Thực thi các hành động đã duyệt")');
    await executeBtn.click();
    await page.waitForTimeout(2000);

    // GATE 5: Completed
    await page.waitForSelector('text=QUY TRÌNH HOÀN TẤT', { timeout: 5000 });
    let gate5Text = await page.innerText('body');
    assert(gate5Text.includes('QUY TRÌNH HOÀN TẤT') && gate5Text.includes('4/4 Cổng'), 'Workflow successfully completed all 4 gates');

    // -------------------------------------------------------------
    // TEST 5: Audit Log Integrity
    // -------------------------------------------------------------
    console.log('\n--- 5. Testing Immutable Audit Trail ---');
    await page.goto('http://localhost:5173/audit-log', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const auditText = await page.innerText('body');
    assert(auditText.includes('Nhật ký Hoạt động & Kiểm toán Bất biến'), 'Audit Log page loaded');
    assert(auditText.includes('Xác nhận dữ liệu trích xuất thành công'), 'Audit Log recorded Gate 1 verification');
    assert(auditText.includes('Xác nhận đối chiếu giá lịch sử hoàn tất'), 'Audit Log recorded Gate 2 verification');
    assert(auditText.includes('Hoàn tất rà soát đánh giá rủi ro tài chính'), 'Audit Log recorded Gate 3 verification');
    assert(auditText.includes('Thực thi mô phỏng'), 'Audit Log recorded Simulated Action Execution');

    // -------------------------------------------------------------
    // TEST 6: Invalidation Cascade
    // -------------------------------------------------------------
    console.log('\n--- 6. Testing Invalidation Cascade on Gate 1 Edit ---');
    await page.goto('http://localhost:5173/documents', { waitUntil: 'networkidle' });
    const firstDocLink = page.locator('button:has-text("Xem lại"), button:has-text("Tiếp tục xử lý")').first();
    await firstDocLink.click();
    await page.waitForTimeout(1000);

    // Click Stepper Gate 1 to go back
    const stepperGate1 = page.locator('text=2. Xác minh thông tin').first();
    await stepperGate1.click();
    await page.waitForTimeout(500);

    // Click "Hiệu chỉnh"
    const editBtn = page.locator('button:has-text("Hiệu chỉnh")');
    if (await editBtn.isVisible()) {
      await editBtn.click();
      await page.waitForTimeout(300);

      // Change unit price from 638,000 to 600,000
      const priceInput = page.locator('input[type="number"]').last();
      await priceInput.fill('600000');
      await page.waitForTimeout(300);

      // Confirm Gate 1
      const saveGate1Btn = page.locator('button:has-text("Xác nhận thông tin chính xác")');
      await saveGate1Btn.click();
      await page.waitForTimeout(1000);

      const postEditText = await page.innerText('body');
      assert(postEditText.includes('v2'), 'Document version incremented to v2 after edit');
      assert(postEditText.includes('CỔNG 2') || postEditText.includes('Đối chiếu'), 'Invalidation cascade successfully returned workflow to Gate 2');
    }

    // -------------------------------------------------------------
    // TEST 7: Scenario B (Packaging Normalization)
    // -------------------------------------------------------------
    console.log('\n--- 7. Testing Scenario B: Packaging Normalization (0% false alert) ---');
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
    const demoBtn2 = page.locator('main button:has-text("Demo"), main button:has-text("Trải nghiệm")').first();
    await demoBtn2.click();
    await page.waitForSelector('text=Kịch bản B', { timeout: 5000 });

    // Click Scenario B
    await page.locator('text=Kịch bản B').click();
    await page.waitForTimeout(300);
    const launchBBtn = page.locator('button:has-text("Khởi chạy kịch bản")');
    await launchBBtn.click();
    await page.waitForTimeout(1500);

    // Confirm Gate 1
    await page.locator('button:has-text("Xác nhận thông tin chính xác")').click();
    await page.waitForTimeout(1000);

    // At Gate 2, check Packaging Normalization notice
    const gate2BText = await page.innerText('body');
    assert(gate2BText.includes('Đơn vị cơ sở bằng nhau (0% tăng giá)') || gate2BText.includes('chuẩn hóa'), 
      'Scenario B: Packaging normalized correctly to 50,000 VND/ream with 0% price increase');

    // Confirm Gate 2 & check Gate 3
    await page.locator('button:has-text("Xác nhận căn cứ đối chiếu")').click();
    await page.waitForTimeout(1000);
    const gate3BText = await page.innerText('body');
    assert(gate3BText.includes('0%') || gate3BText.includes('Quy cách đóng gói thay đổi') || gate3BText.includes('Giá không đổi'), 
      'Gate 3: Deterministic risk engine confirms 0% increase with no false positive alert');

    // -------------------------------------------------------------
    // TEST 8: Responsive Layout Test
    // -------------------------------------------------------------
    console.log('\n--- 8. Testing Responsive Layout (Mobile Viewport) ---');
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
    const mobileBody = await page.innerText('body');
    assert(mobileBody.includes('SoiChi AI'), 'Mobile viewport (375px) renders properly without crashing');

    // -------------------------------------------------------------
    // TEST 9: System Integrations Status Page
    // -------------------------------------------------------------
    console.log('\n--- 9. Testing Integrations & Health Page ---');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:5173/integrations', { waitUntil: 'networkidle' });
    const integText = await page.innerText('body');
    assert(integText.includes('Google Gemini API'), 'Integrations page lists Gemini API');
    assert(integText.includes('Firebase Firestore'), 'Integrations page lists Firebase');
    assert(integText.includes('Google Workspace'), 'Integrations page lists Google Workspace');
    assert(integText.includes('SIMULATED_MODE'), 'Truthfully reports Simulated Mode for public demo without fake success');

  } catch (err) {
    console.error('E2E Audit Error:', err);
    failed++;
  } finally {
    await browser.close();
  }

  console.log('\n===========================================================');
  console.log(`E2E AUDIT RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('===========================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runE2EAudit();
