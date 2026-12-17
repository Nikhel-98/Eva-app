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
        return value?.type === 'eva-encrypted-vault' && typeof value.ciphertext === 'string' && typeof value.salt === 'string' && typeof value.iv === 'string';
      }
      return !!value && typeof value === 'object' && [2, 3, 4, 5, 6].includes(Number(value.schemaVersion));
    } catch { return false; }
  }

  function timestamp(item) {
    const value = item?.updatedAt || extractUpdatedAt(item?.payload || '');
    const parsed = value ? Date.parse(value) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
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

  async function bootstrap({ plainKey, vaultKey }) {
    try {
      const db = await open();
      const tx = db.transaction([STORE, META], 'readonly');
      const [idbItem, meta] = await Promise.all([
        requestValue(tx.objectStore(STORE).get('latest')),
        requestValue(tx.objectStore(META).get('schema'))
      ]);
      const localVault = localStorage.getItem(vaultKey);
      const localPlain = localStorage.getItem(plainKey);
      const localPayload = localVault || localPlain;
      const localItem = localPayload ? { payload: localPayload, encrypted: !!localVault, updatedAt: extractUpdatedAt(localPayload) } : null;
      const validIDB = isUsable(idbItem);
      const validLocal = isUsable(localItem);
      let selected = validIDB ? idbItem : null;
      let migrated = false;

      // Reject obviously damaged payloads before copying them over another copy.
      // The app performs full schema/authentication validation after bootstrap.
      if (validLocal && (!validIDB || timestamp(localItem) >= timestamp(idbItem))) {
        selected = localItem;
        await put(localPayload, !!localVault);
        migrated = true;
      } else if (validIDB) {
        if (idbItem.encrypted) {
          localStorage.setItem(vaultKey, idbItem.payload);
          localStorage.removeItem(plainKey);
        } else {
          localStorage.setItem(plainKey, idbItem.payload);
          localStorage.removeItem(vaultKey);
        }
      }

      await setMeta('schema', { version: 2, migratedFromLocalStorage: migrated || !!meta?.value?.migratedFromLocalStorage });
      lastStatus = 'IndexedDB primary ready · local copy retained as journal';
      return { available: true, migrated, hasSnapshot: !!selected, encrypted: !!selected?.encrypted, status: lastStatus };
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
