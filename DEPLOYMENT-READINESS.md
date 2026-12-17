# Eva deployment readiness

**Author:** Claude, 17 Dec 2026.
**Read against:** `eva-development` @ `89f09ab`.
**Status:** documentation only. Nothing has been deployed, and no workflow, setting or app file was changed.
**Rule:** no real financial data until storage, import, cash-flow and backup/restore tests pass. That is the user's deployment rule.

## 1. What was checked (commands actually run)

| Check | Result |
|---|---|
| `git ls-tree -r --name-only origin/eva-development` | 17 files outside `tests/`. There's no `package.json`, `.github/` workflow, `.nojekyll` or build script. |
| Assets referenced by `index.html` | `styles.css`, `app.js`, `cashflow-engine.js`, `csv-import.js`, `idb-resilience.js`, `register-sw.js`, `manifest.webmanifest` and `icons/eva-192.png`. All are relative paths. |
| `manifest.webmanifest` | `start_url: ./index.html`, `scope: ./`, both relative. |
| `sw.js` | Caches 11 shell files under `eva-shell-v3-2-2`. Pages are network-first, with the cached `index.html` as the offline fallback. Other files are cache-first. It ignores other origins. |
| `register-sw.js` | Registers `./sw.js` only on http or https. Shows "A new Eva version is ready" and reloads after the new version takes over. |
| CSP (meta tag in `index.html`) | `default-src 'self'; script-src 'self'; connect-src 'self'; …`. Nothing is loaded from other sites, and there are no external fonts or CDNs. |
| `eva-standalone.html` opened from disk in headless Chrome | **Broken:** the CSP blocks all 5 of its inline scripts. `EvaCSV` and `EvaCashflow` are undefined, and only the static page shell shows. See section 4. |
| GitHub API, `GET /users/Nikhel-98/repos` | `Eva-app` is **public**, with Pages off and default branch `eva-development`. **`nikhel-98.github.io` already has a Pages site.** See section 3. |

Not run yet: an actual Pages deploy, the app on a real phone, offline mode over HTTPS, and the update notice across two versions.

## 2. Does Eva need a server?

No. It is static HTML, CSS and JavaScript. Data lives in the browser (localStorage and IndexedDB, optionally encrypted), backups are files the user saves, and nothing is fetched from elsewhere. So any static host works. HTTPS is required for the service worker, offline use and installing it as an app.

## 3. Hosting choice

| Option | Cost | Own origin (storage isolation) | Can set HTTP headers | Setup |
|---|---|---|---|---|
| **GitHub Pages**, project site `nikhel-98.github.io/Eva-app/` | free, needs a public repo (it is) | **No**: shares an origin with the existing `nikhel-98.github.io` site | No, meta-tag CSP only | Settings → Pages, no workflow |
| **Cloudflare Pages** (`<name>.pages.dev`) | free | Yes | Yes (`_headers` file) | Needs a Cloudflare account linked to the repo |
| Netlify (`<name>.netlify.app`) | free tier | Yes | Yes (`_headers`) | Needs a Netlify account |

**Why the origin matters:** browsers keep localStorage, IndexedDB and service-worker caches per origin, not per path.
- At `nikhel-98.github.io/Eva-app/`, any script on the user's existing `nikhel-98.github.io` site could read Eva's stored data.
- So could any future Pages project of that account.
- Unencrypted workspaces would be readable that way.

**Recommendation:**
- **Temporary testing with fictional data:** GitHub Pages. It is the simplest, with no new accounts, and was asked for. It is fine while only demo data is used.
- **Before any real data:** move to a host with its own origin. That means Cloudflare Pages, or a custom subdomain such as `eva.<own-domain>` on GitHub Pages. Either removes the shared-origin risk, and Cloudflare also allows real security headers.
- Keep the encrypted vault recommended.

The user decides the host; this table gives the facts.

## 4. Blockers before a release

1. **`eva-standalone.html` doesn't run.**
   - Its CSP is `script-src 'self'`, and its 5 scripts are inline.
   - Fix: add each script's `sha256-…` hash to that file's `script-src`, not `'unsafe-inline'`.
   - The hashes change with every script change, so it needs a small build script, for example `node tools/build-standalone.js`, that embeds the 5 scripts and writes their hashes.
   - Add a test that loads the file in a browser and checks `window.EvaCashflow` exists. Checking the source text isn't enough: today's test passes while the file is dead.
2. **The PR #1 `csv-import.js` syntax error** (see the 15:16 log entry). It must parse before merging.
3. **The linked-account delete bug** (section 0 of `CASHFLOW-PLAN-CF3-CF4-CF6.md`). One ordinary delete stops the app loading; on a phone there's no way out, because Settings isn't in the mobile navigation.
4. **Storage and encryption fixes** on `chatgpt/storage-safety`.
5. **No real data on a shared origin** (section 3).

## 5. Deployment checklist (GitHub Pages, temporary, fictional data)

Done by the user or ChatGPT, after approval:

1. Pick the release commit: a release-candidate branch with the reviewed PRs merged. Run `node --check *.js` and `node --test tests/*.test.js` (all pass, todos allowed).
2. Bump the cache name in `sw.js` (for example `eva-shell-v3-3-0`) and `appVersion` in `normalise`. Update `CHANGELOG.md`.
3. Rebuild `eva-standalone.html` (after blocker 1 is fixed) and open it once from disk to check it runs.
4. Push the release commit to a dedicated `release` branch, so ordinary pushes to `eva-development` don't go live.
5. GitHub → Eva-app → Settings → Pages → "Deploy from a branch" → `release`, `/ (root)` → Save. No workflow is needed.
6. Optionally add an empty `.nojekyll`. No file name starts with `_` today, so it isn't required.
7. Wait for the Pages build, then run the smoke tests (section 7) at `https://nikhel-98.github.io/Eva-app/`.
8. Record the URL, the commit and the smoke-test results in `AI-HANDOVER.md`.

**What gets published:** everything on the `release` branch is public, including `tests/`, `TEST-RESULTS*.md` and `chromium-dom.html`. The repo is public already, so nothing new is exposed. **No user data is ever in the repo**: workspaces and backups stay on the user's devices. Keep it that way: never commit a backup `.json` or an exported CSV.

## 6. Rollback

- Put the `release` branch back on the previous release commit with a revert commit, so history isn't lost.
- **Then bump the service-worker cache name again.** Don't reuse the old one: phones that already have the newer version only update when `sw.js` changes. A rollback is simply a new release with older code.
- Data format: a rollback across a schema bump (for example v7 back to v6) makes the older app refuse v7 data with "Unsupported Eva backup version". Before any release that bumps the schema, export a backup on the old version.

## 7. Smoke tests (each release; fictional data; desktop and a 360–412 px phone)

1. The page loads with no console errors, and the manifest and icons load. Install prompt or "Add to Home Screen" works.
2. The service worker is registered. Load once, go offline and reload: Eva still opens.
3. Add, edit and delete a transaction, a recurring item and a debt; reload; the data is still there.
4. Export a backup → clear site data → restore it; the figures match.
5. Encryption: turn it on with a test passphrase, reload, unlock, turn it off. Check no readable copy is left (the storage branch's tests).
6. CSV import with a small fictional file: preview, duplicates, import, undo.
7. Wealth → Plan: the lowest projected cash shows and the monthly figures add up.
8. Phone size: every main area is reachable, including Settings, and there's no sideways scrolling.
9. Update notice: deploy a change with a new cache name. An open copy shows "A new Eva version is ready", and Reload brings in the new version.
10. Open `eva-standalone.html` from the release, downloaded to disk. It runs (after blocker 1).

## 8. Small follow-ups (not blockers)

- Meta-tag CSP can't set `frame-ancestors`, so on GitHub Pages Eva could be framed by another site. Cloudflare or Netlify headers can stop that, with `frame-ancestors 'none'`.
- Put a short "Is my data uploaded? No" note in the README for testers.
- A GitHub Actions workflow could later run `node --test` on every PR. It's optional; no workflow was created.
