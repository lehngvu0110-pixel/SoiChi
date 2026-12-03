import { useEffect, useState } from 'react';
import { ArrowUpRight, FileCheck2, FileSearch, Fingerprint, History, ShieldCheck } from 'lucide-react';
import './PayGuardPage.css';
type Role='maker'|'reviewer';
type Evidence={supplierTaxId:string|null;bank:string|null;account:string|null;amount:number|null;source:string;quote?:string|null;page?:number|null;invoiceNumber?:string|null;uncertain?:boolean};
type Case={id:string;version:number;mode:'SAMPLE'|'MANUAL'|'LIVE';evidence:Evidence[];finding:{status:'MATCH'|'VERIFY'|'INSUFFICIENT';reasons:string[];vendor:null|{name:string;bank:string;account:string;version:number;contact:string}};decision:string;verification:null|{outcome:string;note:string};resolution:null|{sourceIndex:number;source:string;note:string};requiresIndependentCheck:boolean;audit:{at:string;version:number;actor:Role;action:string;note?:string;changes?:{source:string;field:string;before:string;after:string}[]}[]};
const labels:Record<string,string>={MATCH:'Khớp hồ sơ',VERIFY:'Cần xác minh',INSUFFICIENT:'Thiếu bằng chứng',PENDING:'Chờ duyệt',APPROVED:'Đã duyệt nội bộ',REJECTED:'Từ chối',MORE_EVIDENCE:'Cần bổ sung',ACCOUNT_CHANGED:'Số tài khoản không khớp',BANK_CHANGED:'Ngân hàng không khớp',SOURCE_CONFLICT:'Thông tin giữa các nguồn mâu thuẫn',VENDOR_UNCONFIRMED:'Không tìm được hồ sơ đã xác minh',EVIDENCE_INCOMPLETE:'Thông tin chưa đủ chắc chắn để đối chiếu',VERIFIED_RECORD_MATCH:'Tài khoản và ngân hàng khớp hồ sơ nội bộ',DUPLICATE_INVOICE:'Số hóa đơn đã xuất hiện trong hàng chờ',CASE_CREATED:'Mở hồ sơ',EVIDENCE_UPDATED:'Cập nhật bằng chứng',DECISION_INVALIDATED:'Hủy duyệt phiên bản cũ',INDEPENDENT_VERIFICATION:'Ghi nhận xác minh',VENDOR_RECORD_UPDATED:'Cập nhật danh bạ đã duyệt',SOURCE_RECONCILED:'Ghi nhận nguồn đối chiếu'};
const blank:Evidence={supplierTaxId:null,bank:null,account:null,amount:null,source:'Nhập tay',uncertain:false};
const money=(v:number|null)=>v===null?'—':new Intl.NumberFormat('vi-VN').format(v)+' ₫';
const mask=(v?:string|null)=>v?'•••• '+v.slice(-4):'—';
const titles:Record<Role,string>={maker:'Người lập',reviewer:'Người duyệt'};
const fileData=(file:File)=>new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});
const sessionKey='soichi.payguard.demo-session.v1';
const fieldNames:Record<string,string>={supplierTaxId:'Mã số thuế',bank:'Ngân hàng',account:'Số tài khoản',amount:'Số tiền',invoiceNumber:'Số hóa đơn',uncertain:'Mức độ chắc chắn',quote:'Trích đoạn',page:'Trang'};
function sessionStore(value?:Record<Role,string>|null){
 try{
  if(value===null){sessionStorage.removeItem(sessionKey);return null;}
  if(value){sessionStorage.setItem(sessionKey,JSON.stringify(value));return value;}
  const raw=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
  return raw&&['maker','reviewer'].every(k=>typeof raw[k]==='string'&&/^[\w-]{43}$/.test(raw[k]))?raw as Record<Role,string>:null;
 }catch{return null;}
}
export const PayGuardPage=()=>{
 const [tokens,setTokens]=useState<Record<Role,string>|null>(()=>sessionStore());
 const [role,setRole]=useState<Role>('maker'),[cases,setCases]=useState<Case[]>([]),[selected,setSelected]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[sources,setSources]=useState<Record<string,string>>({});
 const [message,setMessage]=useState(''),[fields,setFields]=useState<Evidence[]|null>(null);
 const [live,setLive]=useState(false),[editing,setEditing]=useState(false),[note,setNote]=useState('');
 const [sourceIndex,setSourceIndex]=useState(0),[resolutionNote,setResolutionNote]=useState(''),[queue,setQueue]=useState<'ALL'|'NEEDS'|'DONE'>('ALL'),[recovering,setRecovering]=useState(()=>!!sessionStore());
 const countNeeds=cases.filter(x=>['PENDING','MORE_EVIDENCE'].includes(x.decision)&&x.finding.status!=='MATCH'||x.requiresIndependentCheck&&['PENDING','MORE_EVIDENCE'].includes(x.decision)).length;
 const countDone=cases.filter(x=>['APPROVED','REJECTED'].includes(x.decision)).length;
 const filtered=cases.filter(x=>queue==='ALL'||(queue==='DONE'?['APPROVED','REJECTED'].includes(x.decision):['PENDING','MORE_EVIDENCE'].includes(x.decision)&&(x.finding.status!=='MATCH'||x.requiresIndependentCheck)));
 const c=cases.find(a=>a.id===selected), source=c?sources[c.id]:undefined;
 useEffect(()=>{if(!file){setPreview('');return;}const u=URL.createObjectURL(file);setPreview(u);return()=>URL.revokeObjectURL(u);},[file]);
 async function api<T>(path:string,body?:unknown,token?:string){
   const r=await fetch('/api/payguard'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
   const out=await r.json();if(!r.ok){if(r.status===401){sessionStore(null);setTokens(null);setCases([]);setSelected('');}throw new Error(out.error||'Không thể xử lý.');}return out as T;
 }
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Không thể xử lý.');}finally{setBusy(false);}};
 async function session(reset=false){if(tokens&&!reset)return tokens; const next=await api<Record<Role,string>>('/session',{});if(reset)Object.values(sources).forEach(URL.revokeObjectURL); sessionStore(next);setTokens(next);setCases([]);setSources({});setRole('maker');setSelected('');setEditing(false);setFields(null);setNote('');setResolutionNote('');setSourceIndex(0);setQueue('ALL');return next;}
 async function reload(token:string){setCases(await api<Case[]>('/cases',undefined,token));}
 useEffect(()=>{
   const restored=sessionStore();
   if(!restored)return;
   let active=true;
   api<Case[]>('/cases',undefined,restored.maker).then(rows=>{
     if(active){setCases(rows);setSelected(rows[0]?.id||'');}
   }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Không thể tải hồ sơ.');})
     .finally(()=>{if(active)setRecovering(false);});
   return ()=>{active=false;};
 },[]);
 const sample=(sample:string)=>run(async()=>{const t=await session();const row=await api<Case>('/cases',{sample},t.maker);await reload(t.maker);setRole('maker');setSelected(row.id);setFields(null);setNote('');setResolutionNote('');setSourceIndex(0);});
 const extract=()=>run(async()=>{if(!file&&!message.trim())throw new Error('Hãy chọn tệp hoặc dán nội dung yêu cầu.');if(file&&file.size>5*1024*1024)throw new Error('Tệp phải nhỏ hơn hoặc bằng 5 MB.');
   const t=await session();const result=await api<{evidence:Evidence[];live:boolean}>('/extract',{file:file?{mime:file.type,data:await fileData(file)}:undefined,message},t.maker);
   setLive(result.live);setFields(result.evidence);setEditing(false);setRole('maker');
 });
 const save=()=>run(async()=>{if(!fields)return;const t=await session();
   if(editing&&c){await api('/cases/'+c.id+'/edit',{version:c.version,evidence:fields},t.maker);}
   else {const row=await api<Case>('/cases',{evidence:fields,mode:live?'LIVE':'MANUAL'},t.maker);if(file){const u=URL.createObjectURL(file);setSources(x=>({...x,[row.id]:u}));}setSelected(row.id);}
   await reload(t.maker);setFields(null);setEditing(false);setNote('');
 });
 const action=(kind:string,data:object={})=>run(async()=>{if(!tokens||!c)return;await api('/cases/'+c.id+'/'+kind,{version:c.version,...data},tokens[role]);await reload(tokens[role]);if(kind==='resolve'){setNote('');setResolutionNote('');}});
 const download=()=>{if(!c)return;const redacted={...c,evidence:c.evidence.map(x=>({...x,account:mask(x.account),quote:undefined})),finding:{...c.finding,vendor:c.finding.vendor?{...c.finding.vendor,account:mask(c.finding.vendor.account)}:null}};const u=URL.createObjectURL(new Blob([JSON.stringify(redacted,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='payguard-bien-ban-v'+c.version+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 return <div className="pg"><header className="pg-header"><div className="pg-brand"><ShieldCheck size={24}/> SoiChi <span>PAYGUARD</span></div><span className="pg-demo-tag">DEMO · DỮ LIỆU GIẢ LẬP</span></header>
 <div className="pg-shell"><section className="pg-hero"><div><div className="pg-kicker">KIỂM SOÁT TRƯỚC THANH TOÁN</div><h1>Kiểm tra người nhận<br/>trước khi chuyển tiền.</h1><p>Đọc chứng từ bằng AI, đối chiếu danh bạ nhà cung cấp và lưu bằng chứng cho từng quyết định.</p></div><div className="pg-hero-seal"><Fingerprint size={64}/><span>01 · Đọc bằng chứng<br/>02 · Xác minh độc lập<br/>03 · Duyệt theo phiên bản</span></div></section>
 {recovering&&<p className="pg-hint" role="status">Đang khôi phục hồ sơ phiên thử…</p>}
 <div className="pg-scenarios"><button disabled={busy} onClick={()=>sample('changed')}>01 / Tài khoản thay đổi <ArrowUpRight size={15}/></button><button disabled={busy} onClick={()=>sample('normal')}>02 / Hóa đơn khớp <ArrowUpRight size={15}/></button><button disabled={busy} onClick={()=>sample('conflict')}>03 / Hai nguồn mâu thuẫn <ArrowUpRight size={15}/></button><button disabled={busy} onClick={()=>sample('uncertain')}>04 / Chứng từ thiếu dữ liệu <ArrowUpRight size={15}/></button></div>
 {error&&<div className="pg-error" role="alert">{error}</div>}
 <div className="pg-grid"><aside>
 <section className="pg-panel"><h2><FileSearch size={19}/> Hồ sơ mới</h2>
 <p className="pg-hint">Chỉ tải tài liệu giả lập. Tệp dùng để trích xuất, không lưu vào máy chủ ứng dụng.</p>
 <label>PDF hoặc ảnh (tối đa 5 MB)<input type="file" accept="application/pdf,image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
 {preview&&<a className="pg-link" href={preview} target="_blank" rel="noreferrer">Mở chứng từ gốc ↗</a>}
 <label>Yêu cầu thanh toán (tùy chọn)<textarea maxLength={6000} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Dán nội dung email giả lập…"/></label>
 <div className="pg-buttons"><button className="pg-primary" disabled={busy} onClick={extract}>{busy?'Đang xử lý…':'Trích xuất bằng AI'}</button><button disabled={busy} onClick={()=>{setFields([{...blank}]);setLive(false);setEditing(false);}}>Nhập tay</button></div></section>
 <section className="pg-panel"><h2><History size={19}/> Hàng chờ <small>{cases.length}</small></h2>
 <div className="pg-buttons pg-filters" aria-label="Lọc hàng chờ">
 <button aria-pressed={queue==='ALL'} onClick={()=>setQueue('ALL')}>Tất cả ({cases.length})</button>
 <button aria-pressed={queue==='NEEDS'} onClick={()=>setQueue('NEEDS')}>Cần xử lý ({countNeeds})</button>
 <button aria-pressed={queue==='DONE'} onClick={()=>setQueue('DONE')}>Đã xử lý ({countDone})</button></div>
 {cases.length===0&&<p className="pg-hint">Chọn kịch bản mẫu hoặc mở hồ sơ mới.</p>}
 {filtered.map(x=><button className={'pg-queue '+(selected===x.id?'pg-selected':'')} key={x.id} onClick={()=>{setSelected(x.id);setFields(null);setEditing(false);setNote('');setResolutionNote('');setSourceIndex(0);}}><span>{x.evidence[0]?.invoiceNumber||x.evidence[0]?.source} <small>v{x.version}</small></span><strong>{x.requiresIndependentCheck&&!x.verification&&['PENDING','MORE_EVIDENCE'].includes(x.decision)?'Cần xác minh độc lập':labels[x.finding.status]}</strong></button>)}
 {tokens&&<button className="pg-reset" disabled={busy} onClick={()=>run(async()=>{await session(true);setFile(null);setMessage('');})}>Bắt đầu phiên mới</button>}</section></aside>
 <main>
 {fields&&<section className="pg-panel"><h2><FileCheck2 size={19}/> {editing?'Sửa bằng chứng':'Xác nhận dữ liệu trích xuất'}</h2>
 <p className="pg-hint">{live&&!editing?'AI đề xuất. Kiểm tra với tài liệu gốc rồi mới lưu.':editing?'Sửa sẽ tăng phiên bản và làm mất hiệu lực quyết định cũ.':'Nhập tay hoặc AI chưa có kết quả. Không biết thì để trống.'}</p>
 {fields.map((item,i)=><fieldset key={i}><legend>{item.source}</legend><div className="pg-fields">
 {([['supplierTaxId','Mã số thuế'],['bank','Ngân hàng'],['account','Số tài khoản'],['amount','Số tiền VND'],['invoiceNumber','Số hóa đơn']] as const).map(([k,l])=><label key={k}>{l}<input inputMode={k==='amount'||k==='account'?'numeric':undefined} value={item[k]??''} onChange={e=>{const str=e.target.value;setFields(old=>old?.map((x,n)=>n===i?{...x,...(k==='account'||k==='bank'?{quote:null}:{}),[k]:k==='amount'?str===''?null:Number(str):str||null}:x)||null);}}/></label>)}
 </div>{item.quote&&<p className="pg-quote">AI đề xuất trích đoạn{item.page?' · Trang '+item.page:''}: {item.quote}</p>}
 <label className="pg-check"><input type="checkbox" checked={!!item.uncertain} onChange={e=>setFields(old=>old?.map((x,n)=>n===i?{...x,uncertain:e.target.checked}:x)||null)}/> Bằng chứng chưa đủ chắc chắn</label></fieldset>)}
 <div className="pg-buttons"><button className="pg-primary" disabled={busy} onClick={save}>Lưu và đối chiếu</button><button onClick={()=>{setFields(null);setEditing(false);}}>Hủy</button></div></section>}
 {c&&!fields&&<section className="pg-panel" aria-label="Kết quả hồ sơ">
 <div className="pg-result-top"><div><div className="pg-kicker">{c.mode==='LIVE'?'AI LIVE':c.mode==='SAMPLE'?'KỊCH BẢN MẪU':'DỮ LIỆU NHẬP TAY'} · PHIÊN BẢN {c.version}</div><h2>{c.finding.vendor?.name||'Nhà cung cấp chưa xác minh'}</h2></div><strong className={'pg-pill '+(c.requiresIndependentCheck&&!c.verification?'VERIFY':c.finding.status)}>{c.requiresIndependentCheck&&!c.verification?'Cần xác minh độc lập':labels[c.finding.status]}</strong></div>
 <div className="pg-evidence"><article><strong>Yêu cầu nhận tiền</strong>{c.evidence.map((e,i)=><p key={i}>{e.source}<br/><b>{e.bank||'—'} · {mask(e.account)}</b> · {money(e.amount)}</p>)}{source&&<a className="pg-link" href={source} target="_blank" rel="noreferrer">Xem chứng từ gốc ↗</a>}</article>
 <article><strong>Danh bạ nội bộ{c.finding.vendor?' · v'+c.finding.vendor.version:''}</strong><p><b>{c.finding.vendor?.bank||'—'} · {mask(c.finding.vendor?.account)}</b></p><p>{c.finding.vendor?.contact||'Chưa có kênh liên hệ đã xác minh.'}</p></article></div>
 <details><summary>Xem chi tiết bằng chứng</summary>{c.evidence.map((e,i)=><p key={i}>{e.source}: {e.bank||'—'} / {e.account||'—'}{e.quote?' · '+e.quote:''}</p>)}</details>
 {c.resolution&&<p className="pg-quote"><strong>Nguồn dùng để đối chiếu:</strong> {c.resolution.source}. {c.resolution.note} Hai nguồn gốc vẫn được lưu trong hồ sơ.</p>}
 <ul className="pg-reasons">{c.finding.reasons.map(s=><li key={s}>{labels[s]||s}</li>)}</ul>
 <p className="pg-hint">Đối chiếu hồ sơ nội bộ, không xác nhận tài khoản ngân hàng và không thực hiện thanh toán.</p>
 <hr/><div className="pg-role" aria-label="Vai trò demo">{(['maker','reviewer'] as const).map(r=><button key={r} aria-pressed={role===r} onClick={()=>setRole(r)}>{titles[r]}</button>)}<strong>{labels[c.decision]}</strong></div>
 {c.verification&&<p className="pg-quote">Xác minh {c.verification.outcome==='CONFIRMED'?'hợp lệ':'không hợp lệ'}: {c.verification.note}</p>}
 {role==='maker'&&c.finding.reasons.includes('SOURCE_CONFLICT')&&<fieldset className="pg-reconcile">
 <legend>Giải quyết mâu thuẫn giữa các nguồn</legend>
 <p className="pg-hint">Chọn nguồn dùng để đối chiếu, ghi lý do và xác minh qua danh bạ. Nguồn còn lại vẫn được lưu để kiểm toán.</p>
 <label>Nguồn dùng để đối chiếu<select value={sourceIndex} onChange={e=>setSourceIndex(Number(e.target.value))}>{c.evidence.map((e,i)=><option key={i} value={i}>{e.source} · {mask(e.account)}</option>)}</select></label>
 <label>Lý do chọn nguồn<textarea maxLength={500} value={resolutionNote} onChange={e=>setResolutionNote(e.target.value)}/></label>
 <button disabled={busy||resolutionNote.trim().length<10} onClick={()=>action('resolve',{sourceIndex,note:resolutionNote})}>Ghi nhận nguồn đối chiếu</button>
 </fieldset>}
 {role==='maker'&&<div><button disabled={busy} onClick={()=>{setEditing(true);setFields(c.evidence.map(e=>({...e})));}}>Sửa bằng chứng</button>
 {c.finding.vendor&&!c.finding.reasons.includes('SOURCE_CONFLICT')&&(c.finding.status==='VERIFY'||c.requiresIndependentCheck)&&['PENDING','MORE_EVIDENCE'].includes(c.decision)&&<><label>Ghi chú xác minh qua kênh đã lưu<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="pg-buttons"><button disabled={busy||note.trim().length<10} onClick={()=>action('verify',{outcome:'CONFIRMED',note})}>Ghi nhận hợp lệ</button><button disabled={busy||note.trim().length<10} onClick={()=>action('verify',{outcome:'DENIED',note})}>Ghi nhận không hợp lệ</button></div></>}</div>}
 {role==='reviewer'&&['PENDING','MORE_EVIDENCE'].includes(c.decision)&&<div className="pg-buttons"><button className="pg-primary" disabled={busy} onClick={()=>action('decision',{decision:'APPROVED'})}>Duyệt nội bộ</button><button disabled={busy} onClick={()=>action('decision',{decision:'MORE_EVIDENCE'})}>Yêu cầu bổ sung</button><button disabled={busy} onClick={()=>action('decision',{decision:'REJECTED'})}>Từ chối</button></div>}
 {role==='reviewer'&&c.decision==='APPROVED'&&c.verification?.outcome==='CONFIRMED'&&!c.audit.some(a=>a.action==='VENDOR_RECORD_UPDATED')&&<button disabled={busy} onClick={()=>action('vendor')}>Cập nhật danh bạ từ hồ sơ đã duyệt</button>}
 <hr/><div className="pg-result-top"><h2><History size={19}/> Nhật ký quyết định</h2><button onClick={download}>Xuất biên bản</button></div>
 <ol className="pg-audit">{[...c.audit].reverse().map((x,i)=><li key={i}><strong>{labels[x.action]||x.action}</strong><span>v{x.version} · {titles[x.actor]} · {new Date(x.at).toLocaleTimeString('vi-VN')}</span>{x.changes?.length?<div className="pg-audit-diff">{x.changes.map((d,j)=><div key={j}><b>{fieldNames[d.field]||d.field}</b>: {d.before} → {d.after} <small>({d.source})</small></div>)}</div>:null}</li>)}</ol>
 </section>}
 {!c&&!fields&&<section className="pg-panel pg-empty"><ShieldCheck size={52}/><h2>Bắt đầu với một yêu cầu thanh toán</h2><p>Thử “Tài khoản thay đổi” để thấy PayGuard giữ hồ sơ, yêu cầu xác minh và ghi lại quyết định.</p></section>}
 </main></div><footer>SOICHI PAYGUARD · Bản trình diễn cho doanh nghiệp nhỏ · Không kết nối thanh toán</footer></div></div>;
};
