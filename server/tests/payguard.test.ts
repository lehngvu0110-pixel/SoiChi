import { describe, expect, it } from 'vitest';
import { compareRecipient, PayGuardWorkspace, type Evidence } from '../src/payguard/domain.js';
const evidence: Evidence = { supplierTaxId: '0100000001', bank: 'VCB', account: '0012345678', amount: 1200000, source: 'Hóa đơn mẫu' };
const changed = { ...evidence, account: '0012345679' };
describe('PayGuard', () => {
  it('preserves leading zeros and matches only exact verified details', () => {
    expect(compareRecipient([evidence]).status).toBe('MATCH');
    expect(compareRecipient([{...evidence, account:'012345678'}]).status).toBe('VERIFY');
  });
  it('flags diverging evidence and never passes blurry or unknown records', () => {
    expect(compareRecipient([evidence, changed]).status).toBe('VERIFY');
    expect(compareRecipient([{...evidence, account:null}]).status).toBe('INSUFFICIENT');
    expect(compareRecipient([{...evidence,supplierTaxId:'9'}]).status).toBe('INSUFFICIENT');
  });
  it('flags bank changes and retains the two evidence sources', () => {
    const result = compareRecipient([evidence, {...evidence, bank:'MB',source:'Email'}]);
    expect(result.status).toBe('VERIFY');
    expect(result.reasons).toContain('SOURCE_CONFLICT');
  });
  it('requires an independent verified review and does not silently update account', () => {
    const ws = new PayGuardWorkspace();
    const item = ws.create([changed]);
    expect(() => ws.decide(item.id,1,'maker','APPROVED')).toThrow();
    expect(() => ws.decide(item.id,1,'reviewer','APPROVED')).toThrow();
    ws.verify(item.id,1,'maker','CONFIRMED','Liên hệ đã lưu xác nhận thay đổi.');
    expect(ws.decide(item.id,1,'reviewer','APPROVED').decision).toBe('APPROVED');
    expect(ws.create([changed]).finding.status).toBe('VERIFY');
  });
  it('invalidates old approvals and refuses a stale decision', () => {
    const ws = new PayGuardWorkspace();
    const item = ws.create([evidence]);
    ws.decide(item.id,1,'reviewer','APPROVED');
    const edited = ws.edit(item.id,1,'maker', [{...evidence,amount:999}]);
    expect(edited.version).toBe(2);
    expect(edited.decision).toBe('PENDING');
    expect(edited.audit.map(x=>x.action)).toContain('DECISION_INVALIDATED');
    expect(() => ws.decide(item.id,1,'reviewer','APPROVED')).toThrow();
  });
});
it('does not approve a duplicate invoice under the same tax ID',()=>{
  const ws=new PayGuardWorkspace();
  const original={...evidence,invoiceNumber:'INV-ORIGINAL'};
  ws.create([original]);
  const repeated=ws.create([original]);
  expect(repeated.finding.reasons).toContain('DUPLICATE_INVOICE');
  ws.verify(repeated.id,1,'maker','CONFIRMED','Confirmed vendor already recorded.');
  expect(()=>ws.decide(repeated.id,1,'reviewer','APPROVED')).toThrow();
});
it('separates an explicit vendor update from payment review',()=>{
  const ws=new PayGuardWorkspace();
  const held=ws.create([evidence]);
  const c=ws.create([changed]);
  ws.verify(c.id,1,'maker','CONFIRMED','Verified on previously registered channel.');
  ws.decide(c.id,1,'reviewer','APPROVED');
  expect(()=>ws.updateVendor(c.id,1,'maker')).toThrow();
  ws.updateVendor(c.id,1,'reviewer');
  expect(ws.create([changed]).finding.status).toBe('MATCH');
  expect(ws.get(held.id).finding.status).toBe('VERIFY');
});
describe('evidence reconciliation and audit',()=>{
  it('keeps both conflicting sources and never lets a selected source skip independent verification',()=>{
    const ws=new PayGuardWorkspace();
    const c=ws.create([evidence,{...changed,source:'Email'}]);
    expect(()=>ws.resolve(c.id,1,'reviewer',0,'Đã chọn nguồn hóa đơn gốc.')).toThrow();
    ws.resolve(c.id,1,'maker',0,'Chọn hóa đơn gốc, giữ lại email làm bằng chứng.');
    expect(c.version).toBe(2);
    expect(c.evidence).toHaveLength(2);
    expect(c.resolution?.source).toBe(evidence.source);
    expect(c.finding.status).toBe('MATCH');
    expect(()=>ws.decide(c.id,2,'reviewer','APPROVED')).toThrow();
    ws.verify(c.id,2,'maker','CONFIRMED','Đã xác minh qua đầu mối trong danh bạ.');
    expect(ws.decide(c.id,2,'reviewer','APPROVED').decision).toBe('APPROVED');
  });
  it('retains the independent verification requirement after editing a conflicting case',()=>{
    const ws=new PayGuardWorkspace();
    const c=ws.create([evidence,{...changed,source:'Email'}]);
    expect(()=>ws.edit(c.id,1,'maker',[evidence])).toThrow();
    ws.edit(c.id,1,'maker',[evidence,{...evidence,source:'Email'}]);
    expect(c.finding.status).toBe('MATCH');
    expect(()=>ws.decide(c.id,2,'reviewer','APPROVED')).toThrow();
  });
  it('shows exactly what changed and skips nonmaterial no-op edits',()=>{
    const ws=new PayGuardWorkspace();
    const c=ws.create([evidence]);
    ws.decide(c.id,1,'reviewer','APPROVED');
    ws.edit(c.id,1,'maker',[{...evidence,account:'0012 345678'}]);
    expect(c.version).toBe(1);
    ws.edit(c.id,1,'maker',[{...changed,amount:25000}]);
    expect(c.audit.at(-1)?.action).toBe('DECISION_INVALIDATED');
    expect(c.audit.at(-1)?.changes?.map(x=>x.field)).toEqual(['account','amount']);
    expect(c.audit.at(-1)?.changes?.[0]?.before).toBe('•••• 5678');
  });
});
