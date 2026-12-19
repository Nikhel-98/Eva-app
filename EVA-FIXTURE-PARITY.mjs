// Fictional fixture comparison utility, not app code. Run locally with:
// node EVA-FIXTURE-PARITY.mjs baseline.json candidate.json
// or: node EVA-FIXTURE-PARITY.mjs --self-test
// Compare captures from the SAME app fixture, account/range/date and engine.
// Object key ordering is ignored; arrays, values, types and missing keys are strict.
// No values are printed. Only fictional captures permitted on public repo.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const kind = v => v===null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const escape = k => String(k).replaceAll('~','~0').replaceAll('/','~1');
export function compare(before, after, path = '', differences = []) {
  if (kind(before)!==kind(after)) {differences.push({path:path||'/',reason:'type changed'});return differences;}
  if (Array.isArray(before)) {
    if(before.length!==after.length) differences.push({path:path||'/',reason:'array length changed'});
    for(let i=0;i<Math.min(before.length,after.length);i++)compare(before[i],after[i],path+'/'+i,differences);
  } else if (before!==null && typeof before==='object') {
    const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].sort();
    for(const k of keys) {
      const p=path+'/'+escape(k);
      if(!Object.hasOwn(before,k)) differences.push({path:p,reason:'key added'});
      else if(!Object.hasOwn(after,k)) differences.push({path:p,reason:'key missing'});
      else compare(before[k],after[k],p,differences);
    }
  } else if(!Object.is(before,after)) differences.push({path:path||'/',reason:'value changed'});
  return differences;
}
function selfTest() {
  const b={scope:{month:'2027-01',range:6},matrix:[{label:'In',minor:12500},{label:'Out',minor:-4000}],lowest:{minor:0,date:'2027-01-02'},missing:null,export:[['In','125.00'],['Out','-40.00']]};
  const clone=()=>JSON.parse(JSON.stringify(b));
  const checks=[
    ['same',clone(),0],
    ['object key order',Object.fromEntries(Object.entries(b).reverse()),0],
    ['one amount',(()=>{const c=clone();c.matrix[1].minor=-3999;return c;})(),1],
    ['date',(()=>{const c=clone();c.lowest.date='2027-01-03';return c;})(),1],
    ['missing vs zero',(()=>{const c=clone();c.missing=0;return c;})(),1],
    ['missing field',(()=>{const c=clone();delete c.lowest.date;return c;})(),1],
    ['export array order',(()=>{const c=clone();c.export.reverse();return c;})(),4],
    ['range mismatch',(()=>{const c=clone();c.scope.range=12;return c;})(),1],
    ['type mismatch',(()=>{const c=clone();c.lowest.minor='0';return c;})(),1],
    ['added record',(()=>{const c=clone();c.matrix.push({label:'Other',minor:1});return c;})(),1]
  ];
  for(const [label,c,n] of checks){assert.equal(compare(b,c).length,n,label);console.log('PASS',label);}
  console.log(checks.length+'/'+checks.length+' fictional self-tests passed');
}
const [,script,...args]=process.argv;
if(args[0]==='--self-test')selfTest();
else if(args.length===2){
  try{
    const before=JSON.parse(readFileSync(args[0],'utf8')),after=JSON.parse(readFileSync(args[1],'utf8'));
    const d=compare(before,after);
    console.log(JSON.stringify({equal:d.length===0,differenceCount:d.length,differences:d.slice(0,100)},null,2));
    process.exitCode=d.length?1:0;
  }catch(e){console.error('Comparison could not run: check file paths and JSON format.');process.exitCode=2;}
}else{console.error('Usage: node EVA-FIXTURE-PARITY.mjs baseline.json candidate.json | --self-test');process.exitCode=2;}
