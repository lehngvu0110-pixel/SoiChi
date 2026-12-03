import {compareRecipient,fixtureEvidence,type Evidence} from '../server/src/payguard/domain.js';
const cases:{group:string;input:Evidence[];shouldHold:boolean}[]=[];
for(let i=0;i<4;i++){
 const base={...fixtureEvidence,amount:1400000+i*10000,invoiceNumber:'EVAL-'+i};
 cases.push({group:'match',input:[base],shouldHold:false});
 cases.push({group:'format only',input:[{...base,bank:'Vietcombank',account:'00 1234 5678'}],shouldHold:false});
 cases.push({group:'changed recipient',input:[{...base,account:'001234567'+i}],shouldHold:true});
 cases.push({group:'conflicting requests',input:[base,{...base,bank:'MB',source:'email'}],shouldHold:true});
 cases.push({group:'unknown supplier',input:[{...base,supplierTaxId:'0109999999'}],shouldHold:true});
 cases.push({group:'unreadable',input:[{...base,account:null,uncertain:true}],shouldHold:true});
}
const results=cases.map(c=>({...c,predicted:compareRecipient(c.input).status!=='MATCH'}));
const report={scope:'Synthetic structured inputs, not model extraction or human effectiveness',cases:results.length,holdCases:results.filter(c=>c.shouldHold).length,falseRelease:results.filter(c=>c.shouldHold&&!c.predicted).length,falseHold:results.filter(c=>!c.shouldHold&&c.predicted).length,rows:results.map(({input,...r})=>r)};
console.log(JSON.stringify(report,null,2));if(report.falseRelease||report.falseHold)process.exitCode=1;
