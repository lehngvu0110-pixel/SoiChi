import { Router, type Request, type Response } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { PayGuardWorkspace, evidenceSchema, fixtureEvidence, type Role } from './domain.js';
import { extractEvidence } from './extract.js';

const ttl=2*60*60*1000;
const evidenceList=z.array(evidenceSchema).min(1).max(2);
const intake=z.object({
  file:z.object({mime:z.enum(['application/pdf','image/png','image/jpeg']),data:z.string().max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).optional(),
  message:z.string().max(6000).optional()
}).refine(v=>!!(v.file||v.message?.trim()));
const version=z.number().int().positive();
type Session={workspace:PayGuardWorkspace;started:number;live:number;maker:string;reviewer:string};
export function payguardRouter(){
  const router=Router();
  const tokens=new Map<string,{session:Session;role:Role}>();
  let systemWindow=Date.now(), systemUses=0, active=0;
  const cleanup=()=>{
    const now=Date.now();
    for(const [token,v] of tokens)if(now-v.session.started>ttl)tokens.delete(token);
  };
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.post('/session',(_req,res)=>{
    cleanup();if(tokens.size>=500)return res.status(429).json({error:'Phiên demo đã đầy. Thử lại sau.'});
    const issue=()=>randomBytes(32).toString('base64url');
    const s:Session={workspace:new PayGuardWorkspace(),started:Date.now(),live:0,maker:issue(),reviewer:issue()};
    tokens.set(s.maker,{session:s,role:'maker'});tokens.set(s.reviewer,{session:s,role:'reviewer'});
    return res.status(201).json({maker:s.maker,reviewer:s.reviewer});
  });
  function auth(req:Request,res:Response,need?:Role){
    const token=(req.get('Authorization')||'').match(/^Bearer ([\w-]{43})$/)?.[1]||'';
    const v=tokens.get(token);
    if(!v||Date.now()-v.session.started>ttl){res.status(401).json({error:'Phiên đã hết hạn. Hãy tạo phiên thử mới.'});return;}
    if(need&&need!==v.role){res.status(403).json({error:'Vai trò hiện tại không được thực hiện thao tác này.'});return;}
    return v;
  }
  const error=(res:Response,e:unknown)=>res.status(e instanceof z.ZodError?400:409).json({error:e instanceof z.ZodError?'Dữ liệu đầu vào không đúng định dạng.':e instanceof Error?e.message:'Không thể xử lý.'});
  router.get('/cases',(req,res)=>{const a=auth(req,res);if(a)res.json(a.session.workspace.list());});
  router.post('/extract',async(req,res)=>{
    const a=auth(req,res,'maker');if(!a)return;
    try{
      const input=intake.parse(req.body);
      if(input.file){
        const bytes=Buffer.from(input.file.data,'base64'), mime=input.file.mime;
        const valid=mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':mime==='image/png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':bytes.subarray(0,3).toString('hex')==='ffd8ff';
        if(!valid||bytes.length>5*1024*1024)return res.status(400).json({error:'Chỉ nhận PDF/JPG/PNG đúng định dạng, tối đa 5 MB.'});
      }
      if(Date.now()-systemWindow>3600000){systemWindow=Date.now();systemUses=0;}
      if(a.session.live>=8||systemUses>=50||active>=3)return res.status(429).json({error:'Đã đạt giới hạn AI live. Có thể tiếp tục bằng nhập tay.'});
      a.session.live++;systemUses++;active++;
      try{return res.json(await extractEvidence(input));}finally{active--;}
    }catch(e){return error(res,e);}
  });
  router.post('/cases',(req,res)=>{
    const a=auth(req,res,'maker');if(!a)return;
    try{
      const p=z.object({sample:z.enum(['normal','changed','conflict','uncertain']).optional(),evidence:evidenceList.optional(),mode:z.enum(['LIVE','MANUAL']).optional()}).parse(req.body);
      const different={...fixtureEvidence,account:'0012345679',source:'Chứng từ mẫu: tài khoản thay đổi',quote:'VCB · 0012345679 · 1.200.000 VND'};
      const samples={normal:[fixtureEvidence],changed:[different],conflict:[fixtureEvidence,{...different,source:'Yêu cầu thanh toán mẫu'}],uncertain:[{...fixtureEvidence,account:null,quote:null,uncertain:true}]};
      if(!p.sample&&!p.evidence)return res.status(400).json({error:'Cần bằng chứng trước khi mở hồ sơ.'});
      return res.status(201).json(a.session.workspace.create(p.sample?samples[p.sample]:p.evidence!,p.sample?'SAMPLE':p.mode||'MANUAL'));
    }catch(e){return error(res,e);}
  });
  router.post('/cases/:id/:action',(req,res)=>{
    const action=req.params.action;
    if(!['edit','resolve','verify','decision','vendor'].includes(action))return res.sendStatus(404);
    const a=auth(req,res,action==='edit'||action==='verify'||action==='resolve'?'maker':'reviewer');if(!a)return;
    const w=a.session.workspace,id=req.params.id;
    try{
      const v=version.parse(req.body?.version);
      if(action==='edit')return res.json(w.edit(id,v,a.role,evidenceList.parse(req.body.evidence)));
      if(action==='resolve')return res.json(w.resolve(id,v,a.role,z.number().int().min(0).max(1).parse(req.body.sourceIndex),z.string().trim().min(10).max(500).parse(req.body.note)));
      if(action==='verify')return res.json(w.verify(id,v,a.role,z.enum(['CONFIRMED','DENIED']).parse(req.body.outcome),z.string().trim().min(10).max(500).parse(req.body.note)));
      if(action==='vendor')return res.json(w.updateVendor(id,v,a.role));
      return res.json(w.decide(id,v,a.role,z.enum(['APPROVED','REJECTED','MORE_EVIDENCE']).parse(req.body.decision)));
    }catch(e){return error(res,e);}
  });
  return router;
}
