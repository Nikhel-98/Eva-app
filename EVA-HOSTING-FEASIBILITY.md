# Eva hosting feasibility and migration decision record (draft)

19 Dec 2026 · ChatGPT architecture lead · No provisioning, deployment or migration authorised.

## Recommendation

Keep the approved private Finance codebase and the existing fictional public reference. Evaluate **ChatGPT Sites as the simpler deployment path** before committing to manual Cloudflare provisioning. Sites is itself built on Cloudflare Workers and supports managed authentication and durable storage bindings; it removes much of the infrastructure setup, not the need for account isolation, encryption, conflict handling and recovery tests. The current production private app is the source of truth.

| Requirement | ChatGPT Sites candidate | Direct Cloudflare candidate |
|---|---|---|
| Runtime | Hosted Worker ESM, static or server-backed build | Worker + static assets |
| Sign-in | Platform ChatGPT sign-in, stable per-site visitor ID, explicit membership server-side | Cloudflare Access, verified application token and account map |
| Family access | Confirm audience/share policy and invited non-owner access; requires compatible ChatGPT identity | Email OTP/Google via allowlisted Access policies |
| Storage | Managed D1 and R2 bindings, provisioned by hosting manifest | Owner configures private R2/D1 |
| Control | Platform-managed deploy/source/secrets; verify portability, export, rollback, quotas, preview routes | Explicit owner-managed config, account, deploy, domain and billing |
| Existing app compatibility | Need Worker adapter and private build; no Claude runtime | Same adaptation needed |
| Encryption/recovery | Application responsibility, exactly the same | Application responsibility, exactly the same |
| Test/pilot | Fictional, owner-private first; test two permitted users | Fictional separate staging; test two permitted users |

This is a feasibility assessment from the Sites skill's current identity/storage/hosting contracts, not a validation of a deployed Eva implementation. No real user data is approved for either route. Direct Cloudflare remains the fallback if Sites cannot meet isolation, security, portability, family access or account-control requirements.

## Lightweight architecture (both candidates)

- One authenticated same-origin Worker/API, stable opaque account ID derived exclusively from trusted platform authenticated identity, explicit invitation/role membership. In Sites, use platform server-side identity integration, never client-supplied headers or email alone; private access boundary does not by itself make the API account-scoped. In Cloudflare, verify Access authentication and token claims. Deny missing identity/unauthorised membership for all data operations.
- Client-side reviewed versioned snapshot envelope, random data key, passphrase-derived wrapping key (held step-2 format as baseline; independent security review before enabling). Unique nonce, authenticated account/workspace/schema/revision context; verify before import. Store no raw key/passphrase server-side. Define independent recovery key/export and forgotten-passphrase consequences. Authentication account recovery is not encryption recovery.
- Private R2 immutable encrypted object per accepted revision; a separate head pointer with an ETag-preconditioned write. Start R2-only as Claude proposes **if** atomic compare-and-swap and retry semantics are proven in the target platform. Do not use a plain read-then-unconditional put or timestamp as concurrency control. If unsupported or unproven, use D1 head with guarded UPDATE and R2 immutable blobs. Never use KV as canonical write authority.
- API sketch: GET /api/workspace/head (identity-scoped revision and ETag), GET /api/workspace/revision/{id} (authorised immutable envelope), PUT /api/workspace/head with expected current ETag or first-write precondition, unique idempotency key and encrypted envelope. Server chooses account/object paths; client cannot request another user's namespace. Stage uniquely named ciphertext, then atomically advance head, returning 409/412 on conflict. Preserve current and pending data; no silent retries against latest revision. Initial write atomically creates head only if absent. Idempotency must distinguish identical retry from same key with different bytes; if response is lost, reconcile head and original operation before retrying. Keep history and orphan cleanup bounded and safe (do not remove referenced or in-flight objects).
- R2 conditional-put acceptance: two writers reading identical head ETag, simultaneous conditional writes, exactly one success and one conflict; read-back head points to intact committed object. Repeat for empty head, delayed old writer after newer save, lost response/retry, interrupted object upload, failed head write, and cleanup during concurrent save. Run against real staged binding, not just mock. ETag comparison verifies expected revision but does not alone authenticate data. If any uncertainty, adopt D1 conditional head; retain immutable R2 history in either model.
- Cache only public/static shell, never identity-dependent API responses; no-store for authenticated data, clear decrypted UI and account-scoped caches on lock/logout, test shared browser switching. Keep encrypted local pending draft isolated by account. Strict CSP, self-host needed font/pdf worker, no public analytics/error payloads, CSRF/origin checks, quotas and request limits. No real data in code, static assets, logs or preview builds.
- Claude runtime dependencies: keep Drive and AI disabled until replaced intentionally. Optional Drive per-user encrypted export only after OAuth/security review. Energy feed ingestion requires authenticated per-account path with independently scoped write-only credentials and replay/size limits; initial pilot can import fictional readings or manual encrypted backups. No private data embedded at build.

## Gates before recommending Sites over direct Cloudflare

1. Verify Site can be shared with individually invited family members while keeping public fictional demo separate. Test anonymous denial and uninvited signed-in denial; validate direct/preview URLs and all API operations.
2. Confirm any plan limits, quotas/costs, lifetime of hosted source/storage, maintenance workflow and version rollback; obtain export path for code and encrypted data so owner is not locked in. No assumptions of unlimited usage/free storage.
3. Build **only after owner approves** a minimal two-account fictional spike, not the whole production app: account A and B store independent ciphertext, server denies cross-account reads/writes/listing, sign-out clears UI, ETag races pass, restore revisions and import/export work. Inspect network/logs for plaintext and confirm secrets stay server-side. Use per-site ID; two distinct sites must not accidentally share accounts or records.
4. Run same security/recovery matrix on whichever host is chosen. Access sign-in does not prove encryption or prevent unauthorised data access unless every operation is scoped; platform-managed hosting is not a security certification.

## Migration after design and security gates

Inventory features, compatibility and owner-specific build patches. Freeze old writes at agreed cutover, make verified encrypted export and untouched backup, run synthetic clean-profile import/restore and compare identities, counts, totals, dates and links. Authenticate production and migrate owner-only data only with explicit approval; verify second device, cloud ciphertext, recovery and export. Maintain old app read-only fallback and reconcile any new writes before rollback. Army/Trading remain old app private. No family invitations until owner-only pilot is accepted.

**Decision needed later:** owner chooses hosting only after the fictional spike and confirmed family access/portability. Direct Cloudflare remains ready as fallback; no real-data upload or production deployment from this document.
