/* Eva v3.0 storage adapter. IndexedDB is the preferred canonical store;
   localStorage is retained as a synchronous journal/compatibility fallback. */
(() => {
  'use strict';
  const DB_NAME = 'eva-resilience';
  const DB_VERSION = 2;
  const STORE = 'snapshots';
  const META = 'meta';
  let dbPromise;
  let writeChain = Promise.resolve();
  let lastStatus = 'Not initialised';
  // The IndexedDB copy this tab last read or wrote (S6). Undefined until bootstrap, which turns the check on.
  let lastSeen;

  function open() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is unavailable'));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error('Could not open Eva storage'));
      request.onblocked = () => reject(new Error('Eva storage upgrade is blocked by another open tab'));
    });
    return dbPromise;
  }

  function requestValue(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
    });
  }

  async function get() {
    const db = await open();
    const tx = db.transaction(STORE, 'readonly');
    return requestValue(tx.objectStore(STORE).get('latest'));
  }

  async function put(payload, encrypted) {
    const db = await open();
    const record = { id: 'latest', payload, encrypted: !!encrypted,
      savedAt: new Date().toISOString(), updatedAt: extractUpdatedAt(payload), format: 2 };
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => { lastSeen = payload; resolve(true); };
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write was aborted'));
    });
  }

  function extractUpdatedAt(payload) {
    try { const parsed = JSON.parse(payload); return parsed.updatedAt || null; }
    catch { return null; }
  }

  function isUsable(item) {
    if (!item || typeof item.payload !== 'string') return false;
    try {
      const value = JSON.parse(item.payload);
      if (item.encrypted || value?.type === 'eva-encrypted-vault') {
        return value?.type === 'eva-encrypted-vault' &&
          value.version === 1 &&
          value.algorithm === 'AES-GCM' &&
          value.kdf === 'PBKDF2-SHA-256' &&
          Number.isInteger(value.iterations) &&
          typeof value.ciphertext === 'string' &&
          typeof value.salt === 'string' &&
          typeof value.iv === 'string';
      }
      return !!value && typeof value === 'object' &&
        [2, 3, 4, 5, 6, 7].includes(Number(value.schemaVersion));
    } catch { return false; }
  }

  function timestamp(item) {
    const value = item?.updatedAt || extractUpdatedAt(item?.payload || '');
    const parsed = value ? Date.parse(value) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function passesApplicationValidation(item, validatePayload) {
    if (!isUsable(item) || typeof validatePayload !== 'function') return false;
    try { return validatePayload(item.payload, !!item.encrypted) === true; }
    catch { return false; }
  }

  async function setMeta(key, value) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(META, 'readwrite');
      tx.objectStore(META).put({ key, value, updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Storage metadata write failed'));
    });
  }

  async function quarantined() {
    const db = await open();
    const tx = db.transaction(META, 'readonly');
    return (await requestValue(tx.objectStore(META).get('quarantine')))?.value || [];
  }

  // A copy that fails validation is kept (the last 5) rather than thrown away, so it can be downloaded later.
  // Readable bytes are never kept once the workspace is encrypted: that would undo encryption (S1).
  async function setAside(items, workspaceEncrypted) {
    const keep = items.filter(item => item && typeof item.payload === 'string' && item.payload && (item.encrypted || !workspaceEncrypted));
    if (!keep.length) return;
    const added = keep.map(item => ({ source: item.source, encrypted: !!item.encrypted, payload: item.payload, at: new Date().toISOString() }));
    await setMeta('quarantine', [...(await quarantined()), ...added].slice(-5));
  }

  async function dropReadableSetAside() {
    const copies = await quarantined();
    const encryptedOnly = copies.filter(copy => copy.encrypted);
    if (encryptedOnly.length !== copies.length) await setMeta('quarantine', encryptedOnly);
  }

  // localStorage is a journal only: a full or blocked journal must not stop IndexedDB from being used.
  function journalWrite(action) {
    try { action(); return true; } catch { return false; }
  }

  async function bootstrap({ plainKey, vaultKey, validatePayload }) {
    try {
      const db = await open();
      const tx = db.transaction([STORE, META], 'readonly');
      const [idbItem, meta] = await Promise.all([
        requestValue(tx.objectStore(STORE).get('latest')),
        requestValue(tx.objectStore(META).get('schema'))
      ]);
      lastSeen = idbItem ? idbItem.payload : null;

      // Read every candidate independently. Never prefer the encrypted key merely
      // because it exists: an interrupted vault transition can leave stale copies.
      const localVaultPayload = localStorage.getItem(vaultKey);
      const localPlainPayload = localStorage.getItem(plainKey);
      const localVaultItem = localVaultPayload
        ? { payload: localVaultPayload, encrypted: true, updatedAt: extractUpdatedAt(localVaultPayload), source: 'local-vault' }
        : null;
      const localPlainItem = localPlainPayload
        ? { payload: localPlainPayload, encrypted: false, updatedAt: extractUpdatedAt(localPlainPayload), source: 'local-plain' }
        : null;

      const validIDB = passesApplicationValidation(idbItem, validatePayload);
      const validVault = passesApplicationValidation(localVaultItem, validatePayload);
      const validPlain = passesApplicationValidation(localPlainItem, validatePayload);
      const validLocals = [validVault ? localVaultItem : null, validPlain ? localPlainItem : null].filter(Boolean);
      const candidates = [
        validIDB ? { ...idbItem, source: 'indexeddb' } : null,
        ...validLocals
      ].filter(Boolean);

      // Never choose between different valid snapshots automatically. This includes
      // IndexedDB-vs-local disagreements as well as encrypted-vs-plain local copies.
      // Leave every candidate untouched for an explicit recovery decision in the UI.
      const distinctCandidates = candidates.some((candidate, index) =>
        candidates.slice(index + 1).some(other =>
          candidate.payload !== other.payload || !!candidate.encrypted !== !!other.encrypted
        )
      );
      if (distinctCandidates) {
        const sources = candidates.map(candidate => candidate.source).join(', ');
        lastStatus = `Storage conflict: different valid snapshots exist (${sources}); none was promoted`;
        return {
          available: true,
          migrated: false,
          hasSnapshot: candidates.length > 0,
          encrypted: candidates.length === 1 ? !!candidates[0].encrypted : false,
          conflict: true,
          // Nothing is promoted and no copy is picked as newer: times come from device clocks, which can be wrong.
          // The app shows the IndexedDB copy while saving is paused and lists every copy (conflictCopies) to choose from.
          // Encrypted conflicts keep the vault path (snapshot null), which asks for the passphrase.
          snapshot: candidates.every(candidate => !candidate.encrypted) ? candidates[0] : null,
          conflictSources: candidates.map(candidate => candidate.source),
          conflictCopies: candidates.map(({ source, payload, encrypted }) => ({ source, payload, encrypted: !!encrypted })),
          status: lastStatus
        };
      }

      const localItem = validLocals[0] || null;
      const validLocal = !!localItem;
      let selected = validIDB ? idbItem : null;
      let migrated = false;

      // Application validation must succeed before a candidate can be promoted.
      if (validLocal && (!validIDB || timestamp(localItem) > timestamp(idbItem))) {
        // An unreadable IndexedDB copy may come from a newer Eva (a later schema): keep its bytes first.
        if (!validIDB && idbItem) await setAside([{ ...idbItem, source: 'indexeddb' }], !!localItem.encrypted);
        await put(localItem.payload, !!localItem.encrypted);
        selected = localItem;
        migrated = true;
      } else if (validIDB) {
        // Synchronise only missing/invalid journal entries. Never overwrite a valid
        // local candidate, even if its timestamp is older or unavailable.
        await setAside([validVault ? null : localVaultItem, validPlain ? null : localPlainItem], !!idbItem.encrypted);
        if (idbItem.encrypted) {
          if (!validVault) journalWrite(() => localStorage.setItem(vaultKey, idbItem.payload));
          if (!localPlainItem || !validPlain) journalWrite(() => localStorage.removeItem(plainKey));
        } else {
          if (!validPlain) journalWrite(() => localStorage.setItem(plainKey, idbItem.payload));
          if (!localVaultItem || !validVault) journalWrite(() => localStorage.removeItem(vaultKey));
        }
      } else if (validLocal) {
        await put(localItem.payload, !!localItem.encrypted);
        selected = localItem;
        migrated = true;
      }

      await setMeta('schema', { version: 3, migratedFromLocalStorage: migrated || !!meta?.value?.migratedFromLocalStorage });
      lastStatus = 'IndexedDB primary ready · local journal retained';
      // The app reads this when the journal could not hold the copy (for example, localStorage is full).
      const snapshot = selected ? { payload: selected.payload, encrypted: !!selected.encrypted } : null;
      return { available: true, migrated, hasSnapshot: !!selected, encrypted: !!selected?.encrypted, conflict: false, snapshot, status: lastStatus };
    } catch (error) {
      lastStatus = `IndexedDB unavailable · localStorage fallback (${error.message})`;
      return { available: false, migrated: false, hasSnapshot: false, encrypted: false, status: lastStatus, error };
    }
  }

  function queueWrite(payload, encrypted) {
    writeChain = writeChain.catch(() => {}).then(() => put(payload, encrypted));
    return writeChain;
  }

  // Writes a snapshot so that a failure at any step still leaves a valid copy, and no stale readable one:
  // 1. IndexedDB, read back to check it holds exactly this copy (throws if not: nothing else is touched);
  // 2. the localStorage journal; if it is full, its now-stale copy is removed, so the next start finds one copy;
  // 3. only then the other format's copy (the readable one when encrypting, the vault when decrypting).
  async function commitNow({ payload, encrypted, plainKey, vaultKey }) {
    // S6: if another tab saved since this tab last read or wrote, refuse rather than overwrite that tab's change.
    if (lastSeen !== undefined) {
      const current = await get();
      if ((current ? current.payload : null) !== lastSeen) throw Object.assign(new Error('Eva was changed in another tab'), { otherTab: true });
    }
    await put(payload, encrypted);
    const back = await get();
    if (!back || back.payload !== payload || !!back.encrypted !== !!encrypted) throw new Error('IndexedDB did not keep the new copy');
    if (encrypted) await dropReadableSetAside();
    const ownKey = encrypted ? vaultKey : plainKey, otherKey = encrypted ? plainKey : vaultKey;
    const journal = journalWrite(() => localStorage.setItem(ownKey, payload));
    if (!journal) journalWrite(() => localStorage.removeItem(ownKey));
    journalWrite(() => localStorage.removeItem(otherKey));
    lastStatus = journal ? 'IndexedDB primary current · local journal retained' : 'IndexedDB primary current · local journal full, so only IndexedDB holds the latest copy';
    return { journal };
  }

  // Queued with this tab's other writes, and held under a lock shared by every Eva tab, so the check in commitNow and
  // the write are one step. shortcut: without Web Locks (Safari before 15.4) two saves in the same instant can still
  // race, and the read-back then throws before localStorage is touched; upgrade if such browsers must be supported.
  const exclusive = fn => (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request)
    ? navigator.locks.request('eva-workspace-write', fn) : fn();
  function commit(options) {
    const result = writeChain.catch(() => {}).then(() => exclusive(() => commitNow(options)));
    writeChain = result;
    return result;
  }

  async function remove() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete('latest');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB cleanup failed'));
    });
  }

  window.EvaIDBResilience = Object.freeze({ open, get, put: queueWrite, commit, remove, bootstrap, quarantined, status: () => lastStatus });
})();
