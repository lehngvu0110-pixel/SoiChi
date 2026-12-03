import {afterEach,expect,it,vi} from 'vitest';
import {extractEvidence} from '../src/payguard/extract.js';
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const reply={supplierTaxId:'0100000001',bank:'VCB',account:'0012345679',amount:1850000,quote:'Receiving account number: 0012345679',page:1};
it('tries 3.8 Flash first, then uses Hydrogen for a retryable provider failure',async()=>{
 vi.stubEnv('GEMINI_API_KEY','test-only');vi.stubEnv('GEMINI_MODEL','gemini-3.8-flash');
 const f=vi.fn().mockResolvedValueOnce(new Response('{}',{status:503})).mockResolvedValueOnce(Response.json({candidates:[{content:{parts:[{thought:true,text:'not JSON'},{text:JSON.stringify(reply)}]}}]}));
 vi.stubGlobal('fetch',f);
 const result=await extractEvidence({file:{mime:'application/pdf',data:'TEST'}});
 expect(result.live).toBe(true);expect(result.model).toBe('gemini-4-hydrogen');
 expect(result.evidence[0].account).toBe(reply.account);
 expect(f.mock.calls[0][0]).toContain('/models/gemini-3.8-flash:');
 expect(f.mock.calls[1][0]).toContain('/models/gemini-4-hydrogen:');
 expect(JSON.parse(f.mock.calls[0][1].body).generationConfig.thinkingConfig.thinkingLevel).toBe('LOW');
});
it('reports masked provider status and skips fallback for an unauthorized key',async()=>{
 vi.stubEnv('GEMINI_API_KEY','invalid-test-key');
 const f=vi.fn().mockResolvedValue(new Response('details containing a secret',{status:403}));
 vi.stubGlobal('fetch',f);
 const r=await extractEvidence({message:'fake invoice'});
 expect(r.live).toBe(false);expect(r.diagnostics?.[0].reason).toBe('provider_http_403');
 expect(JSON.stringify(r)).not.toContain('a secret');expect(f).toHaveBeenCalledTimes(1);
});
