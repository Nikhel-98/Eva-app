// Behaviour tests for idb-resilience.js, run in Node against a small in-memory IndexedDB and localStorage that can be
// made to fail at chosen steps. Each test names the audit item it covers (STORAGE-SECURITY-AUDIT.md on ai-handover).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
const KEYS = { plainKey: 'eva-workspace-v2', vaultKey: 'eva-workspace-encrypted-v1' };

// One browser profile: the stores persist across load() calls, as they do across page reloads.
function makeProfile({ withIndexedDB = true } = {}) {
  const faults = { failPut: false, staleReadBack: false };
  const quota = { bytes: Infinity };
  const stores = new Map();
  const later = fn => setTimeout(fn, 0);
  const db = {
    objectStoreNames: { contains: name => stores.has(name) },
    createObjectStore(name, { keyPath }) { const map = new Map(); map.keyPath = keyPath; stores.set(name, map); },
    close() {},
    transaction() {
      const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
      let pending = 0, failed = false;
      const finish = () => later(() => { if (failed) { tx.onerror?.(); tx.onabort?.(); } else tx.oncomplete?.(); });
      const op = run => {
        const request = { onsuccess: null, onerror: null, result: undefined, error: null };
        pending++;
        later(() => {
          try { request.result = run(); request.onsuccess?.(); }
          catch (e) { failed = true; tx.error = request.error = e; request.onerror?.(); }
          if (--pending === 0) finish();
        });
        return request;
      };
      tx.objectStore = name => {
        const map = stores.get(name);
        return {
          get: key => op(() => {
            const value = map.get(key);
            // Only a record written while the fault is on reads back wrong, so a read before the write is untouched.
            if (value && name === 'snapshots' && value.writtenDuringFault) return { ...value, payload: value.payload + ' ' };
            return value === undefined ? undefined : structuredClone(value);
          }),
          put: record => op(() => {
            if (name === 'snapshots' && faults.failPut) throw new Error('injected IndexedDB write failure');
            map.set(record[map.keyPath], { ...structuredClone(record), ...(name === 'snapshots' && faults.staleReadBack ? { writtenDuringFault: true } : {}) });
          }),
          delete: key => op(() => { map.delete(key); })
        };
      };
      return tx;
    }
  };
  const indexedDB = {
    open() {
      const request = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: db };
      later(() => { if (!stores.size) request.onupgradeneeded?.(); request.onsuccess?.(); });
      return request;
    }
  };
  const items = new Map();
  const localStorage = {
    getItem: key => (items.has(key) ? items.get(key) : null),
    setItem(key, value) {
      value = String(value);
      let used = key.length + value.length;
      for (const [k, v] of items) if (k !== key) used += k.length + v.length;
      if (used > quota.bytes) { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; throw e; }
      items.set(key, value);
    },
    removeItem: key => { items.delete(key); },
  };
  // A fresh copy of the module, as after a page reload.
  const load = () => {
    const window = { localStorage, setTimeout, structuredClone, console, Promise, Date, JSON };
    if (withIndexedDB) window.indexedDB = indexedDB;
    window.window = window;
    vm.createContext(window);
    vm.runInContext(source, window, { filename: 'idb-resilience.js' });
    return window.EvaIDBResilience;
  };
  const latest = () => structuredClone(stores.get('snapshots')?.get('latest') ?? null);
  return { faults, quota, items, load, latest };
}

// Stands in for Eva's normalise and envelope checks: a plain workspace must have an accounts list.
const validatePayload = (payload, encrypted) => {
  const value = JSON.parse(payload);
  if (encrypted) return value.type === 'eva-encrypted-vault';
  if (!Array.isArray(value.accounts)) throw new Error('missing accounts');
  return true;
};
const plain = (n, extra = '') => JSON.stringify({ schemaVersion: 6, updatedAt: `2026-12-17T10:0${n}:00.000Z`, accounts: [{ id: 'a1', name: 'Fictional current account' }], note: `copy ${n}${extra}` });
const vault = n => JSON.stringify({ type: 'eva-encrypted-vault', version: 1, algorithm: 'AES-GCM', kdf: 'PBKDF2-SHA-256', iterations: 250000, salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iv: 'aXZpdml2aXZpdml2', ciphertext: `Y2lwaGVydGV4dA${n}`, updatedAt: `2026-12-17T10:0${n}:00.000Z` });
const bootstrap = api => api.bootstrap({ ...KEYS, validatePayload });

// A profile where one plain copy has been saved to both stores, as for anyone who has used Eva.
async function savedPlainProfile() {
  const profile = makeProfile();
  profile.items.set(KEYS.plainKey, plain(1));
  const api = profile.load();
  await bootstrap(api);
  assert.equal(profile.latest().payload, plain(1));
  return { profile, api };
}

test('S1: turning encryption on leaves no readable copy in IndexedDB or localStorage', async () => {
  const { profile, api } = await savedPlainProfile();
  const result = await api.commit({ payload: vault(2), encrypted: true, ...KEYS });
  assert.equal(result.journal, true);
  assert.equal(profile.latest().payload, vault(2));
  assert.equal(profile.latest().encrypted, true);
  assert.equal(profile.items.get(KEYS.vaultKey), vault(2));
  assert.equal(profile.items.has(KEYS.plainKey), false);
  const reloaded = await bootstrap(profile.load());
  assert.equal(reloaded.conflict, false);
  assert.equal(reloaded.encrypted, true);
});

test('S2: turning encryption off leaves no vault copy and reloads without a conflict', async () => {
  const { profile, api } = await savedPlainProfile();
  await api.commit({ payload: vault(2), encrypted: true, ...KEYS });
  await api.commit({ payload: plain(3), encrypted: false, ...KEYS });
  assert.equal(profile.latest().payload, plain(3));
  assert.equal(profile.latest().encrypted, false);
  assert.equal(profile.items.has(KEYS.vaultKey), false);
  const reloaded = await bootstrap(profile.load());
  assert.equal(reloaded.conflict, false);
  assert.equal(reloaded.snapshot.payload, plain(3));
});

test('fault: if IndexedDB refuses the write, localStorage is left exactly as it was', async () => {
  const { profile, api } = await savedPlainProfile();
  profile.faults.failPut = true;
  await assert.rejects(api.commit({ payload: vault(2), encrypted: true, ...KEYS }), /injected/);
  assert.equal(profile.items.get(KEYS.plainKey), plain(1));
  assert.equal(profile.items.has(KEYS.vaultKey), false);
  assert.equal(profile.latest().payload, plain(1));
});

test('fault: if IndexedDB does not hold what was written, localStorage is left exactly as it was', async () => {
  const { profile, api } = await savedPlainProfile();
  profile.faults.staleReadBack = true;
  await assert.rejects(api.commit({ payload: vault(2), encrypted: true, ...KEYS }), /did not keep/);
  assert.equal(profile.items.get(KEYS.plainKey), plain(1));
  assert.equal(profile.items.has(KEYS.vaultKey), false);
});

test('S3: with localStorage full, the save still reaches IndexedDB and the next start loads it', async () => {
  const { profile, api } = await savedPlainProfile();
  profile.quota.bytes = KEYS.plainKey.length + plain(1).length; // the next, larger copy will not fit
  const bigger = plain(2, ' with a longer note that no longer fits in the journal');
  const result = await api.commit({ payload: bigger, encrypted: false, ...KEYS });
  assert.equal(result.journal, false);
  assert.equal(profile.latest().payload, bigger);
  assert.equal(profile.items.has(KEYS.plainKey), false, 'the stale journal copy is removed, so it cannot conflict');
  const reloaded = await bootstrap(profile.load());
  assert.equal(reloaded.available, true);
  assert.equal(reloaded.conflict, false);
  assert.equal(reloaded.snapshot.payload, bigger);
});

test('fault: a stop between the IndexedDB write and the journal write is a conflict, and both copies are kept', async () => {
  const { profile, api } = await savedPlainProfile();
  await api.put(plain(2), false); // step 1 done, then the tab closed before step 2
  const reloaded = await bootstrap(profile.load());
  assert.equal(reloaded.conflict, true);
  assert.deepEqual([...reloaded.conflictSources].sort(), ['indexeddb', 'local-plain']);
  assert.equal(profile.items.get(KEYS.plainKey), plain(1));
  assert.equal(profile.latest().payload, plain(2));
  // Both copies go to the app, which lists them for the owner to choose; neither is picked as newer.
  assert.deepEqual(Array.from(reloaded.conflictCopies, c => [c.source, c.payload]).sort(), [['indexeddb', plain(2)], ['local-plain', plain(1)]]);
});

test('fault: when only the journal kept the last save (IndexedDB failed), the journal copy is offered too', async () => {
  const { profile } = await savedPlainProfile();
  profile.items.set(KEYS.plainKey, plain(3)); // saveSnapshot's fallback wrote the journal after the IndexedDB write failed
  const reloaded = await bootstrap(profile.load());
  assert.equal(reloaded.conflict, true);
  assert.deepEqual(Array.from(reloaded.conflictCopies, c => [c.source, c.payload]).sort(), [['indexeddb', plain(1)], ['local-plain', plain(3)]]);
  assert.equal(profile.latest().payload, plain(1), 'the older IndexedDB copy is kept for "Check recovery copy"');
});

test('S4: no copy is picked by its clock time, which can be wrong', async () => {
  const stamp = (n, day) => plain(n).replace(/"updatedAt":"[^"]*"/, `"updatedAt":"${day}T00:00:00.000Z"`);
  for (const [idbDay, journalDay] of [['2020-01-01', '2099-01-01'], ['2099-01-01', '2020-01-01']]) {
    const { profile, api } = await savedPlainProfile();
    await api.put(stamp(2, idbDay), false);
    profile.items.set(KEYS.plainKey, stamp(3, journalDay));
    const reloaded = await bootstrap(profile.load());
    assert.equal(reloaded.conflict, true);
    assert.equal(reloaded.snapshot?.source, 'indexeddb', `the copy shown, with IndexedDB at ${idbDay} and the journal at ${journalDay}`);
    assert.equal(reloaded.conflictCopies?.length, 2);
  }
});

test('a local copy that fails validation is set aside (bytes kept) before the journal is repaired', async () => {
  const { profile } = await savedPlainProfile();
  const broken = '{"schemaVersion":6,"note":"no accounts list"}';
  profile.items.set(KEYS.plainKey, broken);
  const api = profile.load();
  const reloaded = await bootstrap(api);
  assert.equal(reloaded.conflict, false);
  assert.equal(profile.items.get(KEYS.plainKey), plain(1));
  const kept = await api.quarantined();
  assert.equal(kept.length, 1);
  assert.equal(kept[0].source, 'local-plain');
  assert.equal(kept[0].payload, broken);
});

test('S11: an IndexedDB copy from a newer Eva is set aside before an older local copy replaces it', async () => {
  const profile = makeProfile();
  const api = profile.load();
  const newer = JSON.stringify({ schemaVersion: 8, accounts: 'not a list in this made-up newer format' });
  await api.put(newer, false);
  profile.items.set(KEYS.plainKey, plain(1));
  await bootstrap(profile.load());
  assert.equal(profile.latest().payload, plain(1));
  const kept = await profile.load().quarantined();
  assert.deepEqual(kept.map(k => [k.source, k.payload]), [['indexeddb', newer]]);
});

test('set-aside copies are capped at the last five', async () => {
  const { profile } = await savedPlainProfile();
  for (let i = 0; i < 7; i++) {
    profile.items.set(KEYS.plainKey, `{"broken":${i}}`);
    await bootstrap(profile.load());
  }
  const kept = await profile.load().quarantined();
  assert.deepEqual(kept.map(k => k.payload), [2, 3, 4, 5, 6].map(i => `{"broken":${i}}`));
});

test('a damaged vault envelope with no other copy is left untouched', async () => {
  const profile = makeProfile();
  const damaged = '{"type":"eva-encrypted-vault","version":1}';
  profile.items.set(KEYS.vaultKey, damaged);
  const result = await bootstrap(profile.load());
  assert.equal(result.hasSnapshot, false);
  assert.equal(profile.items.get(KEYS.vaultKey), damaged);
});

test('commits are serialised: two quick saves end with the later one in both stores', async () => {
  const { profile, api } = await savedPlainProfile();
  await Promise.all([
    api.commit({ payload: plain(2), encrypted: false, ...KEYS }),
    api.commit({ payload: plain(3), encrypted: false, ...KEYS })
  ]);
  assert.equal(profile.latest().payload, plain(3));
  assert.equal(profile.items.get(KEYS.plainKey), plain(3));
});

// S6: two tabs share one profile. Each tab is its own copy of the module, as in the browser.
test('S6: a tab whose copy is out of date does not overwrite another tab\'s save', async () => {
  const { profile, api: tabA } = await savedPlainProfile();
  const tabB = profile.load();
  await bootstrap(tabB);
  await tabA.commit({ payload: plain(2), encrypted: false, ...KEYS });
  await assert.rejects(tabB.commit({ payload: plain(3), encrypted: false, ...KEYS }), e => e.otherTab === true);
  assert.equal(profile.latest().payload, plain(2));
  assert.equal(profile.items.get(KEYS.plainKey), plain(2));
});

test('S6: a tab keeps saving after its own saves, and a reloaded tab saves again', async () => {
  const { profile, api: tabA } = await savedPlainProfile();
  await tabA.commit({ payload: plain(2), encrypted: false, ...KEYS });
  await tabA.commit({ payload: plain(3), encrypted: false, ...KEYS });
  const reloadedB = profile.load();
  await bootstrap(reloadedB);
  await reloadedB.commit({ payload: plain(4), encrypted: false, ...KEYS });
  assert.equal(profile.latest().payload, plain(4));
  await assert.rejects(tabA.commit({ payload: plain(5), encrypted: false, ...KEYS }), e => e.otherTab === true);
  assert.equal(profile.latest().payload, plain(4));
});

test('without IndexedDB, bootstrap reports it and changes nothing', async () => {
  const profile = makeProfile({ withIndexedDB: false });
  profile.items.set(KEYS.plainKey, plain(1));
  const result = await bootstrap(profile.load());
  assert.equal(result.available, false);
  assert.equal(profile.items.get(KEYS.plainKey), plain(1));
});

test('S1: readable copies are not set aside once the workspace is encrypted, and enabling encryption drops old ones', async () => {
  const { profile, api } = await savedPlainProfile();
  profile.items.set(KEYS.plainKey, '{"broken":"readable"}');
  await bootstrap(profile.load()); // workspace still plain: the readable broken copy is kept
  assert.equal((await api.quarantined()).length, 1);
  await api.commit({ payload: vault(2), encrypted: true, ...KEYS });
  assert.deepEqual(await api.quarantined(), [], 'enabling encryption leaves no readable set-aside copy');
  profile.items.set(KEYS.plainKey, '{"broken":"readable again"}');
  await bootstrap(profile.load());
  assert.deepEqual(await api.quarantined(), [], 'a readable copy is removed, not kept, while encrypted');
  assert.equal(profile.items.has(KEYS.plainKey), false);
});

test('an unreadable vault copy is set aside while the workspace is encrypted', async () => {
  const { profile, api } = await savedPlainProfile();
  await api.commit({ payload: vault(2), encrypted: true, ...KEYS });
  const damaged = '{"type":"eva-encrypted-vault","version":1}';
  profile.items.set(KEYS.vaultKey, damaged);
  await bootstrap(profile.load());
  const kept = await api.quarantined();
  assert.deepEqual(kept.map(k => [k.source, k.encrypted, k.payload]), [['local-vault', true, damaged]]);
  assert.equal(profile.items.get(KEYS.vaultKey), vault(2));
});
