# Eva: backing up and getting your data back

Eva keeps your data **only in the browser you use it in**. There is no account and no server copy. A backup file you export is the only copy that lives outside that browser.

**Until storage and recovery have passed an independent review, use fictional data only.** This guide is written so the routine is already a habit when real data is allowed.

## 1. What can lose your data

**Each address has its own data.** Eva's data belongs to one browser **and one web address**:
- A different browser, phone or computer starts empty.
- Each Cloudflare deployment also has its own preview link, such as `1a2b3c.your-project.pages.dev`. That address starts empty too.
- **Always open Eva from the same main address,** and add that one to your Home Screen.

These remove Eva's data with no warning from Eva:
- "Clear browsing data", "Clear site data" or "Delete cookies and site data" for the Eva address;
- uninstalling the Home Screen app on some phones;
- **Safari on iPhone and Mac**: data of a website you have not opened for about 7 days, unless Eva was added to the Home Screen;
- private or incognito windows: everything goes when the window closes.

**Persistent storage:** Eva asks the browser to keep its data on every start. Settings → Data & backups shows the answer:
- "Persistent storage granted": the browser will not clear Eva to free up space.
- "Storage not yet made persistent…": the browser may clear it under storage pressure.
  - **Chrome and Edge** grant it once Eva is installed (Install app, or Add to Home Screen) or used often.
  - **Firefox** may ask you.
  - **Safari** decides by itself; adding to the Home Screen is what helps.

Persistent storage is a safeguard, not a backup.

## 2. The routine

| When | What |
|---|---|
| After any session where you changed things you would not want to retype | Export a backup |
| At least once a week | Export a backup, even if nothing much changed |
| Before clearing browser data, changing phone, turning encryption on or off, or restoring | Export a backup first |
| Every three months | Test that your latest backup restores (section 4) |

- **Keep the last three backups, in two places:** for example, your Downloads folder plus a cloud drive or a USB stick.
- **Settings → Data & backups says when you last backed up in this browser** ("Backup recorded …"). If it says "No backup recorded on this device", make one now.

## 3. Making a backup

1. Open **Settings** (⚙ on a phone) → **Data & backups**.
2. Select **Export backup ↓**. With encryption on, the button is **Export encrypted backup ↓**.
3. The file downloads:
   - `eva-backup-YYYY-MM-DD.json`: readable by **anyone who has the file**. Store it like a bank statement.
   - `eva-encrypted-backup-YYYY-MM-DD.json`: needs your passphrase to open. **Without the passphrase it cannot be opened by anyone, including you.**
4. Move or copy the file to your second place.

## 4. Checking a backup restores (every three months)

Do this in a **private or incognito window**, so your normal copy is not touched:
1. Open a private window, go to Eva's main address, and open **Settings → Data & backups**.
2. Under **Restore a backup**, select **Choose file ↑** and pick your latest backup.
   - Eva checks the file before replacing anything.
   - An encrypted backup asks for its passphrase.
3. Confirm. You should see **"Backup restored."** For an encrypted backup it says "Encrypted backup verified and restored. Enter its passphrase to unlock Eva".
4. Look at the record count under Data & backups, a few balances and the latest transactions. Then close the private window, which discards that copy.

If the restore fails, nothing in your normal browser changed. Make a fresh backup there and test that one.

## 5. Restoring after a problem

1. **Stop entering new data.**
2. If Eva still opens, first select **Export backup ↓** to save what is there now, even if it looks wrong.
3. **Settings → Data & backups → Restore a backup → Choose file ↑**, pick the backup, and confirm "Restore this backup? It will replace the data currently stored in this browser."
   - If encryption was on and the backup is not encrypted, Eva turns encryption off. Turn it on again afterwards (section 7).
   - A wrong passphrase or a damaged file changes nothing: "Backup was not restored… existing data has been left unchanged."
4. Check the figures, then **export a fresh backup straight away**.

## 6. When Eva warns you

| Eva says | What it means | What to do |
|---|---|---|
| "Saved data was not loaded, so Eva has paused saving…" or "Saving is paused to protect the original copy" | Eva found saved data it could not read or check, and stopped saving so it cannot overwrite it | 1. **Download recovery copy** (Settings → Data & backups) and keep the file. 2. Try **Check recovery copy**. 3. If that does not bring your data back, restore your latest backup (section 5). |
| "Two different saved copies were found on this device…" or "…a different saved copy exists: open Settings to choose which to keep" | Two saved copies disagree, for example after a save was cut off or after using Eva in two tabs | 1. **Download recovery copy** first. 2. In Settings → Data & backups, compare the copies. Each shows its record count and how many records are new or changed compared with the other. 3. Select **Use this copy** on the one to keep. Times come from the device's clock, which can be wrong, so go by the records. Export a backup afterwards. An encrypted copy is unlocked first, then **Keep the copy in use** or **Check recovery copy**. |
| "Set-aside copies" in Data & backups | Copies Eva could not read were kept, not deleted | Select **Download** and keep the file (`eva-set-aside-copies-….json`); it may be recoverable later. |
| "Browser storage is unavailable or full…" or "This browser is not retaining changes…" | Changes are only in this tab | **Export a backup before closing the tab.** Then free up space, or leave the private window. |
| "Saved. Browser storage is nearly full…" | Eva now keeps one copy instead of two | Export a backup soon and free up space on the device. |

## 7. The encrypted vault

- **Turn it on:** Settings → Privacy & safety → **Enable encryption**, with a passphrase of at least 10 characters.
  - **The passphrase cannot be recovered.** Store it in a password manager, not with the backups.
  - Straight after turning it on, select **Export encrypted backup ↓**.
- **Each visit:** Eva asks for the passphrase. **Lock Eva now** clears the key from memory.
- **Turn it off:** **Turn off** asks for the passphrase and returns the data to readable storage. Export a backup afterwards.

## 8. Moving to a new phone or browser

1. On the old one, select **Export backup ↓** (or the encrypted one).
2. On the new one, open Eva's main address and restore that file (section 5).
3. Check it, then export a backup from the new one.
4. **Keep the old phone's copy** until you have used the new one for a week.

## 9. Things to avoid

- Two Eva tabs open at once. Changes in one can overwrite the other; a lock between tabs is planned for 1.1.
- Real data in a private window.
- Clearing site data for Eva without a fresh backup.
- Emailing a plain (unencrypted) backup.

## 10. What has been tested

**Automated checks** run in Chrome on Windows with fictional data. They cover:
- export, then restore;
- encrypted backups and a wrong passphrase;
- encryption on, reload, unlock, encryption off;
- recovery copies and set-aside copies;
- browser storage filling up, and a save that fails;
- offline use.

The results are in each pull request and in `RELEASE-1.0-CLOUDFLARE.md` on the `ai-handover` branch.

**Not yet tested:**
- real iPhones, Android phones, Safari and Firefox;
- Safari's 7-day clearing;
- two tabs at once;
- an independent review.
