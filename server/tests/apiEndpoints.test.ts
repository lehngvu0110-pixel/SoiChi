import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { app } from '../src/index.js';
import http from 'http';

describe('SoiChi AI — Express Server API & Upload Error Handling (FIX I & O)', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      // Ephemeral port 0
      server = app.listen(0, () => {
        const addr = server.address() as any;
        baseUrl = `http://localhost:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  // TEST 9A: Unknown API route returns structured JSON 404 (FIX O)
  it('TEST 9A: Unknown API endpoint GET /api/nonexistent returns JSON 404', async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent`);
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.code).toBe('NOT_FOUND');
    expect(data.error).toBe('API endpoint not found');
  });

  // TEST 9B: Upload missing file returns 400 with JSON error
  it('TEST 9B: Uploading without file returns 400 JSON error', async () => {
    const form = new FormData();
    const res = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Không tìm thấy tệp tải lên');
  });

  // TEST 9C: Uploading unsupported media type (.docx) returns 415 JSON error (FIX I)
  it('TEST 9C: Uploading unsupported media type (.docx / text/plain) returns 415 JSON error', async () => {
    const form = new FormData();
    const unsupportedBlob = new Blob(['Fake DOCX Content'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    form.append('file', unsupportedBlob, 'unsupported-document.docx');

    const res = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(415);
    const data = await res.json();
    expect(data.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(data.error).toContain('Chỉ chấp nhận tệp định dạng PDF, JPG, hoặc PNG');
  });

  // TEST 9D: Uploading valid PDF returns 200 with initialized workflow
  it('TEST 9D: Uploading valid PDF file succeeds with 200 and initialized workflow state', async () => {
    const form = new FormData();
    const pdfBlob = new Blob(['%PDF-1.4 mock content'], { type: 'application/pdf' });
    form.append('file', pdfBlob, 'invoice-sample.pdf');

    const res = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(200);
    const workflow = await res.json();
    expect(workflow.id).toBeDefined();
    expect(workflow.filename).toBe('invoice-sample.pdf');
    expect(workflow.gateStatuses[1]).toBe('PROCESSING');
  });

  // TEST: Dashboard returns dynamic spending categories
  it('TEST Dashboard: GET /api/dashboard returns 200 with dynamic spending and risk metrics', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard`);
    expect(res.status).toBe(200);
    const dash = await res.json();
    expect(dash.totalDocuments).toBeDefined();
    expect(Array.isArray(dash.spendingByCategory)).toBe(true);
    expect(Array.isArray(dash.riskDistribution)).toBe(true);
  });

  // TEST 9E: Re-extracting an already verified document returns 400 ALREADY_VERIFIED
  it('TEST 9E: Extracting a document already verified at Gate 1 is rejected with 400 ALREADY_VERIFIED', async () => {
    const testSession = 'sess_test_endpoints_9e';
    const authHeaders = { 'x-session-id': testSession };

    // 1. Upload
    const form = new FormData();
    const pdfBlob = new Blob(['%PDF-1.4 mock content'], { type: 'application/pdf' });
    form.append('file', pdfBlob, 'invoice-verified-guard.pdf');
    const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, { 
      method: 'POST', 
      headers: authHeaders,
      body: form 
    });
    const wf = await uploadRes.json();

    // 2. Extract
    const extRes = await fetch(`${baseUrl}/api/documents/${wf.id}/extract`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'REPLAY', scenarioType: 'SCENARIO_A' }),
    });
    expect(extRes.status).toBe(200);
    const extractedWf = await extRes.json();

    // 3. Verify Gate 1
    const verifyRes = await fetch(`${baseUrl}/api/documents/${wf.id}/gate1/verify`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: extractedWf.extractedData, actor: 'auditor-1' }),
    });
    expect(verifyRes.status).toBe(200);

    // 4. Attempt re-extraction on verified document
    const reExtRes = await fetch(`${baseUrl}/api/documents/${wf.id}/extract`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'REPLAY' }),
    });
    expect(reExtRes.status).toBe(400);
    const errData = await reExtRes.json();
    expect(errData.code).toBe('ALREADY_VERIFIED');
  });

  // TEST 9E: GET /api/health returns integration statuses for Firebase & Google Workspace
  it('TEST 9E: GET /api/health returns valid integration statuses', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('ok');
    expect(data.integrations).toBeDefined();
    expect(data.integrations.firebase).toBeDefined();
    expect(data.integrations.googleWorkspace).toBeDefined();
    expect(data.integrations.googleWorkspace.features).toBeDefined();
    expect(data.integrations.googleWorkspace.features.gmailApi).toBe('LIVE_READY');
    expect(data.integrations.googleWorkspace.features.sheetsApi).toBe('LIVE_READY');
    expect(data.integrations.googleWorkspace.features.calendarApi).toBe('LIVE_READY');
  });

  // TEST 9F: GET /api/auth/google/url handles missing and configured OAuth credentials
  it('TEST 9F: GET /api/auth/google/url returns structured response', async () => {
    const res = await fetch(`${baseUrl}/api/auth/google/url`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('configured');
  });
});
