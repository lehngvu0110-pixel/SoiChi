import express from 'express';
import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import type { Server } from 'node:http';
import { payguardRouter } from '../src/payguard/router.js';
let server:Server;let base:string;
beforeAll(async()=>{const app=express();app.use(express.json());app.use('/pg',payguardRouter());await new Promise<void>(resolve=>{server=app.listen(0,'127.0.0.1',resolve);});base='http://127.0.0.1:'+ (server.address() as {port:number}).port +'/pg';});
afterAll(()=>new Promise<void>((resolve,reject)=>server?.close(e=>e?reject(e):resolve())));
const call=(path:string,data?:unknown,token?:string)=>fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data===undefined?undefined:JSON.stringify(data)});
describe('PayGuard API',()=>{
  it('isolates queues and enforces independent roles',async()=>{
    const a=await (await call('/session',{})).json();
    const b=await (await call('/session',{})).json();
    expect((await call('/cases')).status).toBe(401);
    const c=await (await call('/cases',{sample:'changed'},a.maker)).json();
    expect(await (await call('/cases',undefined,b.maker)).json()).toEqual([]);
    expect((await call('/cases/'+c.id+'/decision',{version:1,decision:'APPROVED'},a.maker)).status).toBe(403);
    expect((await call('/cases/'+c.id+'/decision',{version:1,decision:'APPROVED'},a.reviewer)).status).toBe(409);
    expect((await call('/cases/'+c.id+'/verify',{version:1,outcome:'CONFIRMED',note:'Called registered vendor'},a.maker)).status).toBe(200);
    expect((await call('/cases/'+c.id+'/decision',{version:1,decision:'APPROVED'},a.reviewer)).status).toBe(200);
    const edit=await (await call('/cases/'+c.id+'/edit',{version:1,evidence:[{...c.evidence[0],amount:123}]},a.maker)).json();
    expect(edit.decision).toBe('PENDING');
    expect(edit.version).toBe(2);
  });
});
it('returns explicitly uncertain evidence if Gemini is not configured',async()=>{
 const prior=process.env.GEMINI_API_KEY;delete process.env.GEMINI_API_KEY;
 try{
  const s=await (await call('/session',{})).json();
  const result=await call('/extract',{message:'Yêu cầu mẫu có STK 0012345678.'},s.maker);
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({live:false,evidence:[expect.objectContaining({uncertain:true,account:null})]});
 }finally{if(prior!==undefined)process.env.GEMINI_API_KEY=prior;}
});
it('exposes independent reconciliation over the API',async()=>{
 const s=await (await call('/session',{})).json();
 const c=await (await call('/cases',{sample:'conflict'},s.maker)).json();
 const path='/cases/'+c.id+'/resolve';
 expect((await call(path,{version:1,sourceIndex:0,note:'Đã chọn theo bản gốc.'},s.reviewer)).status).toBe(403);
 const result=await call(path,{version:1,sourceIndex:0,note:'Đã chọn theo bản gốc.'},s.maker);
 expect(result.status).toBe(200);
 expect(await result.json()).toMatchObject({version:2,requiresIndependentCheck:true,resolution:{sourceIndex:0}});
});
