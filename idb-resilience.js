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
      tx.oncomplete = () => resolve(true);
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
        [2, 3, 4, 5, 6].includes(Number(value.schemaVersion));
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

  async function bootstrap({ plainKey, vaultKey, validatePayload }) {
    try {
      const db = await open();
      const tx = db.transaction([STORE, META], 'readonly');
      const [idbItem, meta] = await Promise.all([
        requestValue(tx.objectStore(STORE).get('latest')),
        requestValue(tx.objectStore(META).get('schema'))
      ]);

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
          conflictSources: candidates.map(candidate => candidate.source),
          status: lastStatus
        };
      }

      const localItem = validLocals[0] || null;
      const validLocal = !!localItem;
      let selected = validIDB ? idbItem : null;
      let migrated = false;

      // Application validation must succeed before a candidate can be promoted.
      if (validLocal && (!validIDB || timestamp(localItem) > timestamp(idbItem))) {
        await put(localItem.payload, !!localItem.encrypted);
        selected = localItem;
        migrated = true;
      } else if (validIDB) {
        // Synchronise only missing/invalid journal entries. Never overwrite a valid
        // local candidate, even if its timestamp is older or unavailable.
        if (idbItem.encrypted) {
          if (!validVault) localStorage.setItem(vaultKey, idbItem.payload);
          if (!localPlainItem || !validPlain) localStorage.removeItem(plainKey);
        } else {
          if (!validPlain) localStorage.setItem(plainKey, idbItem.payload);
          if (!localVaultItem || !validVault) localStorage.removeItem(vaultKey);
        }
      } else if (validLocal) {
        await put(localItem.payload, !!localItem.encrypted);
        selected = localItem;
        migrated = true;
      }

      await setMeta('schema', { version: 3, migratedFromLocalStorage: migrated || !!meta?.value?.migratedFromLocalStorage });
      lastStatus = 'IndexedDB primary ready · local journal retained';
      return { available: true, migrated, hasSnapshot: !!selected, encrypted: !!selected?.encrypted, conflict: false, status: lastStatus };
    } catch (error) {
      lastStatus = `IndexedDB unavailable · localStorage fallback (${error.message})`;
      return { available: false, migrated: false, hasSnapshot: false, encrypted: false, status: lastStatus, error };
    }
  }

  function queueWrite(payload, encrypted) {
    writeChain = writeChain.catch(() => {}).then(() => put(payload, encrypted));
    return writeChain;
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

  window.EvaIDBResilience = Object.freeze({ open, get, put: queueWrite, remove, bootstrap, status: () => lastStatus });
})();
