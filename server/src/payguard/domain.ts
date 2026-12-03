import { randomUUID } from 'node:crypto';
import { z } from 'zod';

export const evidenceSchema = z.object({
  supplierTaxId: z.string().max(30).nullable(),
  bank: z.string().max(100).nullable(),
  account: z.string().max(40).nullable(),
  amount: z.number().int().nonnegative().safe().nullable(),
  source: z.string().min(1).max(180),
  quote: z.string().max(300).nullable().optional(),
  page: z.number().int().positive().nullable().optional(),
  invoiceNumber: z.string().max(100).nullable().optional(),
  uncertain: z.boolean().optional(),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export type Role = 'maker' | 'reviewer';
type Decision = 'PENDING' | 'APPROVED' | 'REJECTED' | 'MORE_EVIDENCE';
type Verification = 'CONFIRMED' | 'DENIED';
type Vendor = { name: string; bank: string; account: string; contact: string; version: number };
const vendorId = '0100000001';
const initialVendor: Vendor = { name:'Công ty Minh An (giả lập)', bank:'VCB', account:'0012345678', contact:'Danh bạ nội bộ → Minh An → Kế toán nhà cung cấp (mô phỏng)', version:1 };
export const fixtureEvidence: Evidence = { supplierTaxId: vendorId, bank:'VCB', account:'0012345678', amount:1200000, source:'Hóa đơn mẫu (giả lập)', quote:'VCB · 0012345678 · 1.200.000 VND', page:1, invoiceNumber:'DEMO-001' };
const tax = (s:string|null) => (s||'').replace(/\s/g,'');
const account = (s:string|null) => {const d=(s||'').replace(/\s/g,'');return /^\d{6,24}$/.test(d)?d:'';};
const bank = (s:string|null) => {
  const t=(s||'').normalize('NFC').trim().toUpperCase().replace(/\s+/g,' ');
  return ({VIETCOMBANK:'VCB', MB:'MB', MBBANK:'MB', 'MB BANK':'MB'} as Record<string,string>)[t] || t;
};
type Finding = { status:'MATCH'|'VERIFY'|'INSUFFICIENT'; reasons:string[]; vendor:Vendor|null };
export function compareRecipient(es:Evidence[], vendors:ReadonlyMap<string,Vendor> = new Map([[vendorId,initialVendor]])):Finding {
  const ids=new Set(es.map(e=>tax(e.supplierTaxId)).filter(Boolean));
  const v=ids.size===1 ? vendors.get([...ids][0]) ?? null : null;
  const accounts=new Set(es.map(e=>account(e.account)).filter(Boolean));
  const banks=new Set(es.map(e=>bank(e.bank)).filter(Boolean));
  const amounts=new Set(es.flatMap(e=>e.amount===null ? [] : [e.amount]));
  if(ids.size>1 || accounts.size>1 || banks.size>1 || amounts.size>1) return {status:'VERIFY',reasons:['SOURCE_CONFLICT'],vendor:v};
  if(!v || !accounts.size || !banks.size || !amounts.size || es.some(e=>e.uncertain)) return {status:'INSUFFICIENT',reasons:[!v?'VENDOR_UNCONFIRMED':'EVIDENCE_INCOMPLETE'],vendor:v};
  const reasons:string[]=[];
  if(!accounts.has(v.account)) reasons.push('ACCOUNT_CHANGED');
  if(!banks.has(v.bank)) reasons.push('BANK_CHANGED');
  return {status:reasons.length?'VERIFY':'MATCH',reasons:reasons.length?reasons:['VERIFIED_RECORD_MATCH'],vendor:v};
}
type EvidenceChange = { source:string; field:string; before:string; after:string };
type Audit = { at:string; version:number; actor:Role; action:string; note?:string; changes?:EvidenceChange[] };
type Resolution = {sourceIndex:number;source:string;note:string};
const auditMask=(value:string|null)=>value?'•••• '+value.slice(-4):'—';
function diffEvidence(old:Evidence[],next:Evidence[]){
  const result:EvidenceChange[]=[];
  for(let i=0;i<next.length;i++){
    const a=old[i],b=next[i];
    const fields=[
      ['supplierTaxId',tax(a.supplierTaxId),tax(b.supplierTaxId)],
      ['bank',bank(a.bank),bank(b.bank)],
      ['account',account(a.account),account(b.account)],
      ['amount',String(a.amount??''),String(b.amount??'')],
      ['invoiceNumber',a.invoiceNumber?.trim()||'',b.invoiceNumber?.trim()||''],
      ['uncertain',String(!!a.uncertain),String(!!b.uncertain)],
      ['quote',a.quote||'',b.quote||''],
      ['page',String(a.page??''),String(b.page??'')],
    ];
    for(const [field,from,to] of fields)if(from!==to)result.push({source:a.source,field,before:field==='account'?auditMask(from):field==='quote'?'Nguồn trích cũ':from||'—',after:field==='account'?auditMask(to):field==='quote'?'Nguồn trích mới':to||'—'});
  }
  return result;
}
export type Case = {id:string;version:number;evidence:Evidence[];finding:Finding;decision:Decision;verification:null|{outcome:Verification;note:string};audit:Audit[];resolution:Resolution|null;requiresIndependentCheck:boolean;mode:'SAMPLE'|'LIVE'|'MANUAL'};
export class PayGuardWorkspace {
  private cases = new Map<string,Case>();
  private vendors = new Map([[vendorId,{...initialVendor}]]);
  private event(c:Case,actor:Role,action:string,note?:string,changes?:EvidenceChange[]){c.audit.push({at:new Date().toISOString(),version:c.version,actor,action,note,changes});}
  list(){return [...this.cases.values()].reverse();}
  get(id:string){const x=this.cases.get(id);if(!x)throw new Error('Không tìm thấy hồ sơ.');return x;}
  private current(id:string,version:number){const x=this.get(id);if(x.version!==version)throw new Error('Hồ sơ đã đổi phiên bản. Hãy tải lại.');return x;}
  private compare(evidence:Evidence[],mode:Case['mode'],exclude?:string){
    const result=compareRecipient(evidence,this.vendors);
    if(mode==='SAMPLE')return result;
    const ref=(e:Evidence)=>e.invoiceNumber?.trim()&&tax(e.supplierTaxId)?tax(e.supplierTaxId)+':'+e.invoiceNumber.trim().toUpperCase():'';
    const seen=new Set([...this.cases.values()].filter(c=>c.id!==exclude&&c.mode!=='SAMPLE').flatMap(c=>c.evidence.map(ref)).filter(Boolean));
    if(evidence.some(e=>seen.has(ref(e))))return {...result,status:'VERIFY' as const,reasons:[...result.reasons.filter(r=>r!=='VERIFIED_RECORD_MATCH'),'DUPLICATE_INVOICE']};
    return result;
  }
  private refresh(c:Case,actor:Role,evidence:Evidence[],note:string,changes?:EvidenceChange[]){
    const prior=c.decision;
    c.requiresIndependentCheck ||= c.finding.reasons.includes('SOURCE_CONFLICT') || !!c.resolution;
    c.version++;c.evidence=evidence;c.resolution=null;c.finding=this.compare(evidence,c.mode,c.id);
    c.requiresIndependentCheck ||= c.finding.reasons.includes('SOURCE_CONFLICT');
    c.decision='PENDING';c.verification=null;this.event(c,actor,'EVIDENCE_UPDATED',note,changes);
    if(prior!=='PENDING')this.event(c,actor,'DECISION_INVALIDATED',note,changes);
  }
  create(evidence:Evidence[],mode:Case['mode']='MANUAL'){
    if(this.cases.size>=40)throw new Error('Đã đủ 40 hồ sơ trong phiên thử.');
    const finding=this.compare(evidence,mode);
    const c:Case={id:randomUUID(),version:1,evidence,finding,decision:'PENDING',verification:null,
      audit:[],mode,resolution:null,requiresIndependentCheck:finding.reasons.includes('SOURCE_CONFLICT')};
    this.event(c,'maker','CASE_CREATED',mode);this.cases.set(c.id,c);return c;
  }
  edit(id:string,version:number,role:Role,evidence:Evidence[]){
    if(role!=='maker')throw new Error('Chỉ người lập được sửa chứng từ.');
    const c=this.current(id,version);
    if(c.evidence.length!==evidence.length)throw new Error('Không thể xóa hoặc thêm nguồn khi sửa. Hãy tạo hồ sơ mới nếu bộ chứng từ thay đổi.');
    const next=evidence.map((e,i)=>({...e,source:c.evidence[i].source}));
    const changes=diffEvidence(c.evidence,next);
    if(changes.length)this.refresh(c,role,next,'Người lập cập nhật dữ liệu.',changes);
    return c;
  }
  resolve(id:string,version:number,role:Role,sourceIndex:number,note:string){
    const c=this.current(id,version),source=c.evidence[sourceIndex];
    if(role!=='maker'||!source||!c.finding.reasons.includes('SOURCE_CONFLICT')||note.trim().length<10)
      throw new Error('Cần chọn một nguồn trong hồ sơ đang mâu thuẫn và ghi lý do.');
    const finding=this.compare([source],c.mode,c.id);
    if(finding.status==='INSUFFICIENT'||finding.reasons.includes('DUPLICATE_INVOICE'))throw new Error('Nguồn đã chọn chưa đủ bằng chứng hoặc trùng hóa đơn.');
    c.version++;c.resolution={sourceIndex,source:source.source,note:note.trim()};c.finding=finding;
    c.requiresIndependentCheck=true;c.decision='PENDING';c.verification=null;
    this.event(c,role,'SOURCE_RECONCILED',source.source+': '+note.trim());
    return c;
  }
  verify(id:string,version:number,role:Role,outcome:Verification,note:string){const c=this.current(id,version);if(role!=='maker'||!c.finding.vendor||note.trim().length<10||!['PENDING','MORE_EVIDENCE'].includes(c.decision))throw new Error('Cần người lập, hồ sơ nhà cung cấp và ghi chú xác minh.');c.verification={outcome,note:note.trim()};this.event(c,role,'INDEPENDENT_VERIFICATION',outcome+': '+note.trim());return c;}
  decide(id:string,version:number,role:Role,decision:Exclude<Decision,'PENDING'>){const c=this.current(id,version);
    if(role!=='reviewer'||!['PENDING','MORE_EVIDENCE'].includes(c.decision))throw new Error('Chỉ người duyệt được quyết định trên hồ sơ đang chờ.');
    if(decision==='APPROVED' && (c.finding.status==='INSUFFICIENT' || (c.finding.reasons.includes('SOURCE_CONFLICT') || c.finding.reasons.includes('DUPLICATE_INVOICE')) || c.verification?.outcome==='DENIED' || ((c.finding.status==='VERIFY'||c.requiresIndependentCheck) && c.verification?.outcome!=='CONFIRMED')))throw new Error('Cần xử lý mâu thuẫn hoặc xác minh qua kênh đã lưu trước khi duyệt.');
    c.decision=decision;this.event(c,role,decision);return c;}
  updateVendor(id:string,version:number,role:Role){const c=this.current(id,version);
    if(role!=='reviewer'||c.decision!=='APPROVED'||c.verification?.outcome!=='CONFIRMED'||c.finding.status!=='VERIFY'||c.finding.reasons.includes('SOURCE_CONFLICT')||!c.finding.vendor)throw new Error('Cần xác minh và phê duyệt hồ sơ trước khi cập nhật danh bạ.');
    const selected=c.resolution?[c.evidence[c.resolution.sourceIndex]]:c.evidence;const e=selected.find(i=>account(i.account)&&bank(i.bank));const key=tax(selected.find(i=>tax(i.supplierTaxId))?.supplierTaxId??null);const current=this.vendors.get(key);
    if(!e||!current||current.version!==c.finding.vendor.version)throw new Error('Hồ sơ nhà cung cấp đã đổi. Cần đối chiếu lại.');
    this.vendors.set(key,{...current,bank:bank(e.bank),account:account(e.account),version:current.version+1});
    for(const other of this.cases.values()) if(other.id!==c.id&&other.evidence.some(x=>tax(x.supplierTaxId)===key))this.refresh(other,role,other.evidence,'Hồ sơ nhà cung cấp đổi phiên bản.');
    this.event(c,role,'VENDOR_RECORD_UPDATED');return c;
  }
}
