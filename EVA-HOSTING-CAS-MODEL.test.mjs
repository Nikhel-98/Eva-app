// Design evidence only: run node --test EVA-HOSTING-CAS-MODEL.test.mjs.
// This synchronous in-memory model assumes atomic commit; it does NOT demonstrate R2/D1 behavior, cryptography,
// real authentication, durability, retention, multi-process concurrency, or production readiness.
// Fictional-only executable model; not production server or actual Cloudflare test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
class Model {
  accounts = new Map();
  objects = new Map();
  serial = 0;
  invite(subject, account) { this.accounts.set(subject, {account, head:null}); }
  require(subject) { const x=this.accounts.get(subject); if(!x) throw Object.assign(new Error('denied'),{status:403}); return x; }
  head(subject) { const h=this.require(subject).head; return h ? {revision:h.revision,etag:h.etag} : null; }
  stage(subject, {expected=null, id, ciphertext}) {
    const a=this.require(subject), digest=hash(ciphertext);
    const key=a.account+'/'+id, prior=this.objects.get(key);
    if(prior && (prior.digest!==digest || prior.expected!==expected)) throw Object.assign(new Error('operation mismatch'),{status:409});
    if(!prior) this.objects.set(key,{account:a.account,id,digest,expected,ciphertext});
    return {key,subject,expected};
  }
  commit(subject, staged) {
    const a=this.require(subject), o=this.objects.get(staged.key);
    if(!o || o.account!==a.account || staged.subject!==subject) throw Object.assign(new Error('denied'),{status:403});
    // The committed chain is authoritative. It records previously committed operation IDs for safe retry after later saves.
    for(let h=a.head; h; h=h.parent) if(h.key===staged.key) return {status:200,etag:h.etag,revision:h.revision,replay:true};
    if((a.head?.etag??null)!==o.expected) return {status:409,head:this.head(subject)};
    const h={revision:++this.serial,etag:'head-'+this.serial,key:staged.key,parent:a.head}; a.head=h; return {status:200,etag:h.etag,revision:h.revision,replay:false};
  }
  read(subject,key) { const a=this.require(subject);const o=this.objects.get(key);
    if(!o || o.account!==a.account) throw Object.assign(new Error('not found'),{status:404});
    for(let h=a.head;h;h=h.parent) if(h.key===key) return o.ciphertext;
    throw Object.assign(new Error('not found'),{status:404});
  }
}
const fixture=()=>{const m=new Model();m.invite('A','account-a');m.invite('B','account-b');return m;};
test('anonymous and uninvited identities denied',()=>{const m=fixture();for(const s of [null,'C'])assert.throws(()=>m.head(s),{status:403});});
test('two initial writes: exactly one winner, loser retained but not committed',()=>{const m=fixture(),a=m.stage('A',{id:'one',ciphertext:'fictional cipher one'}),b=m.stage('A',{id:'two',ciphertext:'fictional cipher two'});assert.equal(m.commit('A',a).status,200);assert.equal(m.commit('A',b).status,409);assert.equal(m.read('A',a.key),'fictional cipher one');assert.throws(()=>m.read('A',b.key),{status:404});assert.ok(m.objects.has(b.key));});
test('two same-revision edits: exactly one winner',()=>{const m=fixture(),base=m.stage('A',{id:'base',ciphertext:'cipher baseline'}),expected=m.commit('A',base).etag;const x=m.stage('A',{expected,id:'x',ciphertext:'cipher x'}),y=m.stage('A',{expected,id:'y',ciphertext:'cipher y'});assert.equal(m.commit('A',x).status,200);assert.equal(m.commit('A',y).status,409);assert.equal(m.read('A',base.key),'cipher baseline');});
test('lost response replay after a later accepted save never advances head',()=>{const m=fixture(),a=m.stage('A',{id:'first',ciphertext:'cipher first'}),first=m.commit('A',a);const b=m.stage('A',{expected:first.etag,id:'later',ciphertext:'cipher later'}),later=m.commit('A',b);assert.equal(m.commit('A',a).replay,true);assert.equal(m.head('A').etag,later.etag);});
test('same operation ID changed payload or base is a conflict',()=>{const m=fixture();m.stage('A',{id:'same',ciphertext:'cipher original'});assert.throws(()=>m.stage('A',{id:'same',ciphertext:'cipher changed'}),{status:409});assert.throws(()=>m.stage('A',{id:'same',ciphertext:'cipher original',expected:'other'}),{status:409});});
test('staged but interrupted upload does not become head',()=>{const m=fixture(),a=m.stage('A',{id:'orphan',ciphertext:'cipher staged'});assert.equal(m.head('A'),null);assert.throws(()=>m.read('A',a.key),{status:404});});
test('cross-account read and commit denied; independent head preserved',()=>{const m=fixture(),a=m.stage('A',{id:'same',ciphertext:'cipher a'}),b=m.stage('B',{id:'same',ciphertext:'cipher b'});m.commit('A',a);m.commit('B',b);assert.throws(()=>m.read('B',a.key),{status:404});assert.throws(()=>m.commit('B',a),{status:403});assert.equal(m.read('B',b.key),'cipher b');});
