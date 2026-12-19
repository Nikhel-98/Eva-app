// Fictional model only. Assumes an atomic compare-and-commit boundary, which
// must be implemented and tested in actual storage. No real source or data.
import test from 'node:test';
import assert from 'node:assert/strict';
class Store {
  constructor() { this.disk={revision:1, data:'base', sealed:true}; this.lock={epoch:1}; this.serial=1; this.conflicts=[]; }
  peer(data) { this.disk={revision:++this.serial,data,sealed:true}; } // null is a tombstone, not absence of revision
  open() { return {base:this.disk.revision, epoch:this.lock.epoch,data:this.disk.data, pending:null}; }
  edit(tab,data) { tab.pending={base:tab.base,epoch:tab.epoch,data}; }
  quarantine(tab) {
    if(tab.pending) { this.conflicts.push({...tab.pending}); tab.pending=null; }
  }
  flush(tab) {
    const p=tab.pending;
    if(!p) return 'nothing';
    // Compare actual base at actual commit, not a freshly read disk revision.
    if(!this.lock || p.epoch!==this.lock.epoch || p.base!==this.disk.revision) {this.quarantine(tab);return 'conflict';}
    this.disk={revision:++this.serial,data:p.data,sealed:true};
    tab.data=p.data; tab.base=this.disk.revision; tab.pending=null; return 'saved';
  }
  prepareRemoval(tab) {
    const p=tab.pending;
    if(!this.lock || tab.epoch!==this.lock.epoch || tab.base!==this.disk.revision ||
       (p && (p.base!==this.disk.revision || p.epoch!==this.lock.epoch))) {this.quarantine(tab);return null;}
    return {expected:this.disk.revision,epoch:this.lock.epoch,data:p ? p.data : this.disk.data,pending:p};
  }
  commitRemoval(tab,plan) {
    if(!plan || !this.lock || this.lock.epoch!==plan.epoch || this.disk.revision!==plan.expected ||
      tab.pending!==plan.pending) {this.quarantine(tab);return 'conflict';}
    // Atomic abstract boundary: persist data and remove lock together, invalidate old queued writes.
    this.disk={revision:++this.serial,data:plan.data,sealed:false};this.lock=null;
    tab.pending=null;tab.base=this.disk.revision;tab.data=plan.data;return 'removed';
  }
  remove(tab){return this.commitRemoval(tab,this.prepareRemoval(tab));}
}
test('unchanged data: removal succeeds',()=>{const s=new Store(),t=s.open();assert.equal(s.remove(t),'removed');assert.deepEqual(s.disk,{revision:2,data:'base',sealed:false});assert.equal(s.lock,null);});
test('peer replacement before staging: refusal preserves peer and lock',()=>{const s=new Store(),t=s.open();s.peer('peer');assert.equal(s.remove(t),'conflict');assert.equal(s.disk.data,'peer');assert.ok(s.lock);});
test('peer deletion before staging: refusal preserves tombstone',()=>{const s=new Store(),t=s.open();s.peer(null);assert.equal(s.remove(t),'conflict');assert.equal(s.disk.data,null);assert.ok(s.lock);});
test('local-only pending edit: remove commits newest local value; delayed writer inert',()=>{const s=new Store(),t=s.open();s.edit(t,'local');assert.equal(s.remove(t),'removed');assert.equal(s.flush(t),'nothing');assert.equal(s.disk.data,'local');assert.equal(s.disk.sealed,false);});
for(const peer of ['peer',null]){
 test('peer '+(peer===null?'deletion':'replacement')+' plus local pending: both preserved',()=>{const s=new Store(),t=s.open();s.peer(peer);s.edit(t,'local');assert.equal(s.remove(t),'conflict');assert.equal(s.flush(t),'nothing');assert.equal(s.disk.data,peer);assert.equal(s.conflicts[0].data,'local');assert.ok(s.lock);});
}
test('peer arrives after staging: final generation/revision check refuses',()=>{const s=new Store(),t=s.open();s.edit(t,'local');const p=s.prepareRemoval(t);s.peer('peer late');assert.equal(s.commitRemoval(t,p),'conflict');assert.equal(s.disk.data,'peer late');assert.equal(s.conflicts[0].data,'local');assert.ok(s.lock);});
test('normal delayed write also checks original base even without removal',()=>{const s=new Store(),t=s.open();s.edit(t,'local');s.peer('peer');assert.equal(s.flush(t),'conflict');assert.equal(s.disk.data,'peer');assert.equal(s.conflicts[0].data,'local');});
test('ABA (peer writes then restores same value) still changes revision',()=>{const s=new Store(),t=s.open();s.peer('other');s.peer('base');assert.equal(s.remove(t),'conflict');assert.ok(s.lock);});
test('lock changes during staging: refuse, preserve draft',()=>{const s=new Store(),t=s.open();s.edit(t,'local');const p=s.prepareRemoval(t);s.lock={epoch:2};assert.equal(s.commitRemoval(t,p),'conflict');assert.equal(s.lock.epoch,2);assert.equal(s.conflicts[0].data,'local');});
