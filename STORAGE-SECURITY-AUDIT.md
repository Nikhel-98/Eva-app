# Eva storage, encryption and privacy audit

**Author:** Claude, 17 Dec 2026.
**Read against:** `eva-development` @ `89f09ab` (`app.js`, `idb-resilience.js`, `index.html`, `sw.js`, `register-sw.js`).
**`chatgpt/storage-safety`:** still at `89f09ab` with no commits, so there is nothing to compare yet.
**Status:** documentation only. No storage code, branch or data was changed.

**Labels:**
- **Confirmed:** read directly in the source, or reproduced (said where).
- **Hypothesis:** follows from the code, but not reproduced.

Offsets like `app.js@18681` are character positions, because the file's lines are very long.

## 1. How Eva stores data today (confirmed)

**Keys:**
- `localStorage['eva-workspace-v2']` holds the plain workspace (JSON).
- `localStorage['eva-workspace-encrypted-v1']` holds the vault envelope: AES-256-GCM, with a key derived by PBKDF2-SHA-256 at `VAULT_ITERATIONS=250000`, a 16-byte salt and a 12-byte IV.
- IndexedDB `eva-resilience` → store `snapshots`, record `latest`, which is `{payload, encrypted, savedAt, updatedAt, format: 2}`. It also has a `meta` store.

**Plain save** (`save()`, `app.js@18681`):
- `localStorage.setItem(KEY, snapshot)` runs synchronously first, then `mirrorToIndexedDB()` runs asynchronously, unawaited and in a chain.
- If `setItem` throws, Eva switches to `storageMode='session'` and shows "Browser storage is unavailable or full…". After that nothing is saved.

**Vault save:**
- Encryption runs in a promise chain that coalesces revisions. Then `setItem(VAULT_KEY)`, then `removeItem(KEY)`, then a mirror of the envelope to IndexedDB.
- On failure it notifies the user and sets `vaultLastSaveOk=false`.

**Startup** (`EvaIDBResilience.bootstrap`, `idb-resilience.js:105`):
- It reads the IndexedDB `latest` record, the local vault and the local plain copy, and checks each with `validatePayload`: `normalise` for plain copies, envelope validation for vaults.
- If two or more valid copies **differ**, it reports a conflict, promotes none, and Eva pauses saving (`storageLoadError`).
- Otherwise it promotes the newer valid copy by `updatedAt`, or fills in a missing journal entry.

**Other tabs** (`app.js@113093`): a `storage` event on `KEY` replaces `state` with the other tab's data. A vault change locks the tab. There's no `navigator.locks` and no `BroadcastChannel`.

**Recovery and backup:**
- "Download recovery copy" saves the raw unreadable snapshot.
- "Restore IndexedDB recovery copy" asks for confirmation and validates first.
- A backup export is plain JSON, or an encrypted envelope when the vault is on.
- Restoring a plain backup while the vault is on turns encryption off, with a warning in the confirmation.

**Persistence:** `navigator.storage.persist()` is requested at start, and the result is shown in Settings.

**CSP** (meta tag): `script-src 'self'` and `connect-src 'self'`. Nothing is loaded from other sites. User text goes through `esc()` before `innerHTML` (checked in an earlier review).

## 2. Failure-mode matrix

Likelihood is for one person's normal use: **H** = expect it, **M** = plausible, **L** = rare.

| # | Risk | Status | Impact | Likelihood | How it's detected today | Safe recovery behaviour | Regression test |
|---|---|---|---|---|---|---|---|
| S1 | **A readable copy survives turning encryption on.** `enableEncryptedVault` (`app.js@65400`) writes the vault to localStorage and removes the plain key, but **never updates IndexedDB**. The plain snapshot stays in IndexedDB `latest` until the next save. **Reproduced 16:26 on the demo (`89f09ab`):** after turning encryption on, and again after a reload, IndexedDB `latest` was plain JSON with readable account names, while localStorage held only the envelope. The reload showed the lock screen and "Saved Eva data could not be validated. Saving is paused". A new user is affected too, because Eva copies the workspace to IndexedDB when it starts. | **Confirmed (reproduced 16:26)** | **High**: the "encrypted" data is still readable in IndexedDB. Reloading before any edit gives a conflict ("Conflicting encrypted and unencrypted local copies…") and pauses saving. | **H**: you turn encryption on and close the tab | Only the conflict notice on the next start | Enabling should `await` an IndexedDB write of the envelope, and only then remove the plain key. If the write fails, stay unencrypted and say so. | Enable the vault, then read IndexedDB `latest`: it's encrypted and the plain key is gone. Reload: no conflict. |
| S2 | **Turning encryption off has the same gap in reverse.** `disableEncryptedVault` (`app.js@69661`) writes the plain key and removes the vault key, with no IndexedDB write. Its `catch` reports any failure, quota included, as a wrong passphrase. | Confirmed (source) | Medium: a conflict on reload. Misleading message. | M | Conflict notice | Write IndexedDB first. Separate "wrong passphrase" from "storage failed". | Disable, then reload: no conflict, and IndexedDB is plain. Simulate a quota error: the message names storage. |
| S3 | **Saving depends on localStorage's limit of about 5 MB.** `save()` writes localStorage first. If that throws, the IndexedDB mirror is never attempted, and Eva switches to session-only for the rest of the visit. | Confirmed (source); the size where it fails is a hypothesis | **High** once reached: nothing persists, and closing the tab loses the changes. | M over time: full-history CSV imports, at roughly 200 bytes per transaction, reach 5 MB near 25,000 transactions | The notice "Browser storage is unavailable or full…" | Make IndexedDB the store that must succeed, and keep a small localStorage journal (or none) when it's full. Show the workspace size in Settings. | Stub `localStorage.setItem` to throw `QuotaExceededError`: the save still reaches IndexedDB, and the user is told. |
| S4 | **A vault save can be cut off between steps.** `setItem(VAULT_KEY)`, then `removeItem(KEY)`, then the IndexedDB mirror. A crash between the first two leaves both a vault and a plain copy. | Hypothesis (ordering confirmed) | Medium: a conflict on the next start, safe but alarming. While both exist, the plain copy is readable. | L | Conflict notice | Write the vault to IndexedDB first, then localStorage, then remove the plain key. On start, a plain copy older than a valid vault can be removed after asking. | Fault injection: throw after the first `setItem`. Next start: one prompt, data intact. |
| S5 | **The last change is lost if a tab closes during an encrypted save.** Encryption is asynchronous, and there's no `beforeunload` or `pagehide` guard. | Hypothesis | Low to medium: one edit lost | L | None | Warn on `beforeunload` while `vaultSaveChain` is pending. | Edit, then close the page immediately while the save is pending: a prompt appears. |
| S6 | **Two tabs race.** There's no lock. Each tab writes localStorage, then IndexedDB asynchronously, so the two stores can end up holding different tabs' data. Last writer wins in each. | Hypothesis (no lock confirmed) | Medium: a conflict on the next start, or one tab's edit lost | L to M (phone plus desktop don't share storage; it's two tabs on one device) | Conflict notice, or nothing | `navigator.locks.request('eva-save', …)` around save, or a `BroadcastChannel` that makes the other tabs read-only. | Two pages: interleaved saves give the same final data in both stores. |
| S7 | **Wrong passphrase or damaged vault.** AES-GCM rejects both. `unlockVault` shows one message for either, and nothing is overwritten. | Confirmed (source) | Low: safe | M | Message | Keep it. Optionally separate a damaged envelope (validation fails) from a wrong passphrase. | Wrong passphrase: locked and unchanged. Flipped ciphertext byte: "damaged" message, unchanged. |
| S8 | **A forgotten passphrase means the data is gone.** No recovery key, by design. | Confirmed (design) | High for that user | L to M | **The enable dialog already warns** ("Eva cannot reset or recover it…", checked 16:26) | Add a tick box ("I understand"), and offer an encrypted backup straight after enabling. | The enable dialog needs the tick box. |
| S9 | **Restoring a backup.** Plain backups go through `normalise` and a confirmation, and are written to localStorage with a fallback. A plain backup restored while the vault is on turns encryption off, with a warning. | Confirmed (source) | Low: safe | M | Confirmation text | Keep it. Offer "restore and stay encrypted". | Restore a plain backup with the vault on: still encrypted after choosing that. |
| S10 | **One ordinary delete or edit makes Eva refuse its own data.** Deleting a linked account leaves dangling links that `normalise` rejects on every load and restore. **Changing a linked Current account to a Cash ISA does the same**, because `normalise` requires those links to be Current, Savings or Cash. | **Confirmed (reproduced 15:06 and 16:13)** | **High**: saving pauses and nothing loads. On a phone there's no Settings, so no way out. | M | Notice, saving paused | See `CASHFLOW-PLAN-CF3-CF4-CF6.md` section 0: refuse the delete, and have `normalise` clear dangling links. | Already listed in the plan, section 0. |
| S11 | **Schema downgrade or mixed versions.** `normalise` and `isUsable` accept schema versions 2–6. `sw.js` serves scripts cache-first, while pages are network-first. Right after an update, a new `index.html` can run with an older cached `app.js` until the new service worker takes over. | Confirmed (cache policy); the version mix is a hypothesis | Medium: a v7 workspace opened by v6 code is refused ("Unsupported Eva backup version"), saving pauses, and nothing is lost | L to M at each schema bump | Notice | Bump the cache name at every release, as now. Keep refusing newer schemas. Show the app and data version in Settings. Before a schema bump, prompt for a backup. | A v7 payload in v6 code is refused and nothing is overwritten. |
| S12 | **Other code on the same origin can read the data, and could control Eva.** localStorage, IndexedDB and service workers belong to the origin. On GitHub Pages at `nikhel-98.github.io/Eva-app/`, the user's existing `nikhel-98.github.io` site shares the origin. Its scripts can read plain workspaces, and **a root-scope service worker from that site could control `/Eva-app/` and serve altered code, for example to capture the passphrase.** | Confirmed (shared origin, see `DEPLOYMENT-READINESS.md`); the attack is a hypothesis | **High** if the other site is ever compromised, or adds a root-scope service worker | L, but serious | None | Host on its own origin before real data: Cloudflare Pages, or a custom subdomain. | A deployment check: Eva's origin hosts nothing else. |
| S13 | **XSS inside Eva.** `script-src 'self'`, no inline scripts in `index.html`, and `esc()` on user text. | Confirmed (CSP); `esc()` coverage checked in an earlier review | High if found; currently unlikely | L | — | Keep CSP strict. Never use `'unsafe-inline'` for scripts (PR #3 keeps this). | Escape sweep: every render with `<img onerror>` in user text shows it as text. |
| S14 | **A lost or shared device.** Without the vault, anyone with the unlocked browser profile can read everything. Downloaded plain backups sit in Downloads. | Confirmed (design) | High without the vault | M | None | Recommend the vault and encrypted backups for real data. Name plain backup files clearly, and offer to delete them after restore. | The backup dialog recommends encryption when the vault is off. |
| S15 | **The browser evicts storage.** Without persistent storage, browsers may clear site data under storage pressure. Safari clears script-written storage after 7 days without a visit, for sites not installed to the home screen. | Confirmed (the persist request); browser behaviour from public browser documentation | High: everything gone | L on Android Chrome once installed or persisted; M on iPhone Safari in a tab | Settings shows "Browser did not grant persistent storage" | Install as an app, and keep regular backups. Make the backup reminder more prominent when persistence isn't granted. | Settings shows the persistence status, and the reminder escalates when it's not granted. |
| S16 | **The PBKDF2 work factor.** 250,000 iterations of SHA-256. Current public guidance (OWASP, 2023) is 600,000 for PBKDF2-HMAC-SHA256. Envelopes accept 100,000–1,000,000. | Confirmed (source); the guidance is a fact, not advice | Medium: makes offline guessing of a weak passphrase cheaper | L to M | — | New vaults at 600,000. Existing vaults re-wrap at the next unlock. Also require a passphrase length. | Envelope iterations ≥ 600,000 after enabling or re-wrapping. Old envelopes still unlock. |

## 3. Ranked fixes (smallest safe first)

1. **S10, the linked-account delete** (plan section 0). It's small and stops one click from locking the user out.
2. **S1 and S2, the encryption transitions.** Await an IndexedDB write of the new form before removing the old one, and separate the error messages. About 20 lines in `enableEncryptedVault` and `disableEncryptedVault`.
3. **S3, saving at the localStorage limit.** Treat a successful IndexedDB write as a successful save, keep localStorage as a best-effort journal, and show the workspace size.
4. **Settings on mobile** (from the v3.2.2 review). Every recovery path goes through Settings.
5. **S8 and S14:** the forgotten-passphrase warning, and encrypted backups by default for real data.
6. **S6:** a save lock with `navigator.locks`, falling back to read-only in the other tabs.
7. **S16:** 600,000 iterations for new vaults, with re-wrapping on unlock.
8. **S4 and S5:** write order, and a guard when the page closes.
9. **S11:** show the versions in Settings, and prompt for a backup before a schema bump.

## 4. Must be fixed before any real financial data

- **S1:** turning encryption on leaves the data readable.
- **S10:** one delete locks the user out.
- **S3:** saving silently stops at the localStorage limit. If not fixed, at least warn well before the limit.
- **S12:** a separate origin from `nikhel-98.github.io`.
- **Settings reachable on mobile.**
- **A tested backup and restore round trip** on the target phone (smoke test 4 in `DEPLOYMENT-READINESS.md`).

The rest can follow in normal releases.

## 5. For `chatgpt/storage-safety`

The branch has no commits yet. When it does, I'll compare it against S1–S16, read-only. Things to keep:
- The no-automatic-choice rule for conflicting copies in `bootstrap` is right; keep it.
- Every change to the order of writes needs a fault-injection test: throw between each step and check the next start.
