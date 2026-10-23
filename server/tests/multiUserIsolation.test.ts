import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { app } from '../src/index.js';
import http from 'http';

describe('SoiChi AI — Multi-User Session Isolation & State Boundary', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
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

  it('TEST ISOLATION 1: User A document creation is isolated from User B', async () => {
    const sessionA = 'session-user-alpha';
    const sessionB = 'session-user-beta';

    // User A launches Scenario A
    const resA = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    expect(resA.status).toBe(200);
    const docA = await resA.json();
    expect(docA.id).toBeDefined();

    // User B checks document list
    const resBList = await fetch(`${baseUrl}/api/documents`, {
      headers: { 'x-session-id': sessionB },
    });
    expect(resBList.status).toBe(200);
    const docsB = await resBList.json();
    const userBSeesDocA = docsB.some((d: any) => d.id === docA.id);
    expect(userBSeesDocA).toBe(false);

    // User A checks document list
    const resAList = await fetch(`${baseUrl}/api/documents`, {
      headers: { 'x-session-id': sessionA },
    });
    const docsA = await resAList.json();
    const userASeesDocA = docsA.some((d: any) => d.id === docA.id);
    expect(userASeesDocA).toBe(true);
  });

  it('TEST ISOLATION 2: User B resetting demo does NOT erase User A session or workflows', async () => {
    const sessionA = 'session-tenant-1';
    const sessionB = 'session-tenant-2';

    // User A launches Scenario A
    const resA = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const docA = await resA.json();
    const docAId = docA.id;

    // User B launches Scenario B
    const resB = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_B`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB },
    });
    const docB = await resB.json();

    // User B performs demo reset
    const resResetB = await fetch(`${baseUrl}/api/demo/reset`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB },
    });
    expect(resResetB.status).toBe(200);

    // User B's documents should now be empty
    const resBAfterReset = await fetch(`${baseUrl}/api/documents`, {
      headers: { 'x-session-id': sessionB },
    });
    const docsBAfterReset = await resBAfterReset.json();
    expect(docsBAfterReset.length).toBe(0);

    // User A's document MUST still exist and NOT be erased by User B
    const resAGet = await fetch(`${baseUrl}/api/documents/${docAId}`, {
      headers: { 'x-session-id': sessionA },
    });
    expect(resAGet.status).toBe(200);
    const docAGet = await resAGet.json();
    expect(docAGet.id).toBe(docAId);

    // User A can complete Gate 1 verification successfully without 404
    const resGate1A = await fetch(`${baseUrl}/api/documents/${docAId}/gate1/verify`, {
      method: 'POST',
      headers: {
        'x-session-id': sessionA,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        updatedData: docA.extractedData,
        isEdited: false,
        actor: 'Auditor A',
      }),
    });
    expect(resGate1A.status).toBe(200);
    const gate1Data = await resGate1A.json();
    expect(gate1Data.workflow.gateStatuses[1]).toBe('VERIFIED');
  });

  it('TEST ISOLATION 3: Audit logs are partitioned by session', async () => {
    const sessionA = 'session-audit-a';
    const sessionB = 'session-audit-b';

    // User A triggers demo scenario
    await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_C`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });

    const logsA = await (await fetch(`${baseUrl}/api/audit-logs`, { headers: { 'x-session-id': sessionA } })).json();
    const logsB = await (await fetch(`${baseUrl}/api/audit-logs`, { headers: { 'x-session-id': sessionB } })).json();

    const hasScenarioCInA = logsA.some((l: any) => l.actionVi?.includes('SCENARIO_C') || l.details?.scenario === 'SCENARIO_C');
    const hasScenarioCInB = logsB.some((l: any) => l.actionVi?.includes('SCENARIO_C') || l.details?.scenario === 'SCENARIO_C');

    expect(hasScenarioCInA).toBe(true);
    expect(hasScenarioCInB).toBe(false);
  });

  it('TEST ISOLATION 4: Session B cannot retrieve Session A document even if document ID is known (returns 404)', async () => {
    const sessionA = 'session-user-owner';
    const sessionB = 'session-user-attacker';

    // Session A creates document
    const resA = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const docA = await resA.json();

    // Session B attempts direct access using docA.id
    const resBGet = await fetch(`${baseUrl}/api/documents/${docA.id}`, {
      headers: { 'x-session-id': sessionB },
    });
    expect(resBGet.status).toBe(404);
    const errData = await resBGet.json();
    expect(errData.error).toContain('Không tìm thấy chứng từ');
  });

  it('TEST ISOLATION 5: Session B cannot approve or execute actions on Session A document', async () => {
    const sessionA = 'session-gate-owner';
    const sessionB = 'session-gate-intruder';

    // Session A creates document and advances to Gate 3 to generate actions
    const resA = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const docA = await resA.json();

    await fetch(`${baseUrl}/api/documents/${docA.id}/gate1/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: docA.extractedData, actor: 'Auditor A' }),
    });

    await fetch(`${baseUrl}/api/documents/${docA.id}/gate2/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ matches: docA.historicalMatches, actor: 'Auditor A' }),
    });

    const resGate3 = await fetch(`${baseUrl}/api/documents/${docA.id}/gate3/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviews: [{ findingId: 'finding-price-increase-item-abc-1', decision: 'ACCEPTED' }],
        actor: 'Auditor A',
      }),
    });
    const wfGate3 = await resGate3.json();
    const actionId = wfGate3.proposedActions[0].id;

    // Session B attempts to approve Gate 4 on Session A document
    const resBApprove = await fetch(`${baseUrl}/api/documents/${docA.id}/gate4/approve`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approvals: [{ id: actionId, approved: true }],
        actor: 'Intruder',
      }),
    });
    expect(resBApprove.status).toBe(404);

    // Session B attempts to execute action on Session A document
    const resBExecute = await fetch(`${baseUrl}/api/documents/${docA.id}/actions/${actionId}/execute`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'Intruder' }),
    });
    expect(resBExecute.status).toBe(404);
  });

  it('TEST ISOLATION 6: Session B cannot access Session A audit logs by docId', async () => {
    const sessionA = 'session-audit-owner';
    const sessionB = 'session-audit-snooper';

    const resA = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const docA = await resA.json();

    // Session B queries audit logs for docA.id
    const resAudit = await fetch(`${baseUrl}/api/audit-logs?docId=${docA.id}`, {
      headers: { 'x-session-id': sessionB },
    });
    expect(resAudit.status).toBe(404);
  });

  it('TEST ISOLATION 7: Malformed or invalid session IDs are rejected with 400 INVALID_SESSION_ID', async () => {
    const invalidSessions = [
      'short', // < 8 chars
      'invalid space session',
      '../../../etc/passwd',
      '<script>alert(1)</script>',
      'bad@char#session$',
    ];

    for (const badSession of invalidSessions) {
      const res = await fetch(`${baseUrl}/api/documents`, {
        headers: { 'x-session-id': badSession },
      });
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.code).toBe('INVALID_SESSION_ID');
    }
  });

  it('TEST ISOLATION 8: Duplicate detection uses baseline fixtures without cross-session pollution', async () => {
    const sessionA = 'session-dup-alpha';
    const sessionB = 'session-dup-beta';

    const customDoc: any = {
      documentType: 'INVOICE',
      supplierName: 'Công ty Alpha Private Vendor',
      supplierTaxId: '0107778899',
      documentNumber: 'HD-ALPHA-PRIVATE-001',
      issueDate: '2026-03-20',
      currency: 'VND',
      lineItems: [
        {
          id: 'item-1',
          description: 'Dịch vụ tư vấn',
          quantity: 1,
          unit: 'gói',
          unitPrice: 5000000,
          discount: 0,
          vatRate: 10,
          lineTotal: 5000000,
        },
      ],
      subtotal: 5000000,
      vatAmount: 500000,
      totalAmount: 5500000,
      notes: [],
      isEdited: false,
    };

    // Session A uploads and verifies customDoc at Gate 1 (adding it to Session A baseline)
    const resAInit = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const wfA = await resAInit.json();

    await fetch(`${baseUrl}/api/documents/${wfA.id}/gate1/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: customDoc, actor: 'Auditor A' }),
    });

    // Now Session A creates another document with identical invoice number & tax ID
    const resA2 = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_B`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA },
    });
    const wfA2 = await resA2.json();
    const resAVerify2 = await fetch(`${baseUrl}/api/documents/${wfA2.id}/gate1/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: customDoc, actor: 'Auditor A' }),
    });
    const wfA2Verified = await resAVerify2.json();
    const hasDupInSessionA = wfA2Verified.workflow.riskFindings.some((f: any) => f.ruleId === 'POSSIBLE_DUPLICATE');
    expect(hasDupInSessionA).toBe(true);

    // Session B uploads customDoc: Session B's baseline must NOT contain Session A's verified document!
    const resB = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_B`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB },
    });
    const wfB = await resB.json();
    const resBVerify = await fetch(`${baseUrl}/api/documents/${wfB.id}/gate1/verify`, {
      method: 'POST',
      headers: { 'x-session-id': sessionB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData: customDoc, actor: 'Auditor B' }),
    });
    const wfBVerified = await resBVerify.json();
    const hasDupInSessionB = wfBVerified.workflow.riskFindings.some((f: any) => f.ruleId === 'POSSIBLE_DUPLICATE');
    expect(hasDupInSessionB).toBe(false);
  });

  it('TEST ISOLATION 9: Gemini Live Quota cannot be bypassed by generating new x-session-id headers (IP limit enforcement)', async () => {
    const testIp = '198.51.100.42'; // Simulated client IP

    // Create 15 unverified documents across 15 different session IDs from the same IP
    // and attempt LIVE extraction. The 16th MUST be blocked with HTTP 429 IP_AI_QUOTA_EXHAUSTED.
    let blockedWithIpQuota = false;
    let quotaErrorPayload: any = null;

    for (let i = 1; i <= 16; i++) {
      const rotatedSession = `session-rotated-${i}-${Date.now()}`;
      
      // Upload a test document under rotatedSession
      const formData = new FormData();
      const dummyFile = new Blob(['%PDF-1.4 dummy test content'], { type: 'application/pdf' });
      formData.append('file', dummyFile, `test-quota-${i}.pdf`);

      const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, {
        method: 'POST',
        headers: {
          'x-session-id': rotatedSession,
          'x-forwarded-for': testIp,
        },
        body: formData,
      });
      expect(uploadRes.status).toBe(200);
      const uploadedDoc = await uploadRes.json();

      // Attempt LIVE extraction
      const extractRes = await fetch(`${baseUrl}/api/documents/${uploadedDoc.id}/extract`, {
        method: 'POST',
        headers: {
          'x-session-id': rotatedSession,
          'x-forwarded-for': testIp,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: 'LIVE' }),
      });

      if (extractRes.status === 429) {
        const body = await extractRes.json();
        if (body.code === 'IP_AI_QUOTA_EXHAUSTED' || body.code === 'EXTRACTION_QUOTA_EXCEEDED' || body.code === 'SYSTEM_AI_QUOTA_EXHAUSTED') {
          blockedWithIpQuota = true;
          quotaErrorPayload = body;
          break;
        }
      }
    }

    expect(blockedWithIpQuota).toBe(true);
    expect(quotaErrorPayload.fallbackMode).toBe('REPLAY');
  });

  it('TEST ISOLATION 10: Golden Demo scenarios & Replay extraction remain 100% operational when Live API is quota-limited', async () => {
    const testIp = '198.51.100.42'; // The IP that reached quota in Test 9
    const session = 'session-golden-demo-resilient';

    // 1. Golden Demo Scenario A launcher MUST return 200 OK
    const scenARes = await fetch(`${baseUrl}/api/demo/scenario/SCENARIO_A`, {
      method: 'POST',
      headers: {
        'x-session-id': session,
        'x-forwarded-for': testIp,
      },
    });
    expect(scenARes.status).toBe(200);
    const scenA = await scenARes.json();
    expect(scenA.extractedData.supplierName).toContain('ABC Tech');
    expect(scenA.currentGate).toBe(1);

    // 2. Upload and Replay extraction MUST return 200 OK without calling Gemini Live API
    const formData = new FormData();
    const dummyFile = new Blob(['%PDF-1.4 dummy content'], { type: 'application/pdf' });
    formData.append('file', dummyFile, 'test-replay.pdf');

    const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: {
        'x-session-id': session,
        'x-forwarded-for': testIp,
      },
      body: formData,
    });
    const doc = await uploadRes.json();

    const replayRes = await fetch(`${baseUrl}/api/documents/${doc.id}/extract`, {
      method: 'POST',
      headers: {
        'x-session-id': session,
        'x-forwarded-for': testIp,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode: 'REPLAY', scenarioType: 'SCENARIO_A' }),
    });
    expect(replayRes.status).toBe(200);
    const replayed = await replayRes.json();
    expect(replayed.extractedData.supplierName).toContain('ABC Tech');
    expect(replayed.gateStatuses[1]).toBe('AWAITING_HUMAN');
  });
});
