# Eva: checks on your own phone and laptop

For the owner, once 1.0.1 is uploaded. This is the real-device part of the release checklist in
`INTEGRATION-AND-RELEASE-PLAN.md`, section 5. The automated suites now cover the rest of that checklist.

**Before you start:**
- Use **fictional data only**.
- The passphrase is a throwaway one you will never use for anything real.
- It takes about 20 minutes a device.
- Do it on your phone (Safari on an iPhone, or Chrome on Android) and on your laptop (Chrome or Edge).

Write down pass or fail for each step. Send me the results, or put them in `AI-HANDOVER.md`.

## 1. Open and install
1. Open Eva at its address.
2. Install it:
   - **iPhone:** Share → Add to Home Screen.
   - **Android or laptop:** the install icon or menu item.
3. Open Eva from the new icon.
4. Go to **Settings → Data & backups** and copy the storage line exactly, for example "Persistent storage granted" or
   "Storage not yet made persistent…".

## 2. A change survives closing
1. **Quick add → Spending:** "Device test 1", £1.23, today.
2. Close Eva completely: swipe it away, or quit the browser.
3. Reopen it.

**Pass:** "Device test 1" is in **Wealth → Activity**.

## 3. Backup and a test restore
Follow `BACKUP-AND-RECOVERY.md` sections 3 and 4.
1. **Settings → Export backup.** Check the file is in Files or Downloads.
2. Open a **private window**, go to Eva, then **Settings → Choose file** and pick the backup.

**Pass:** "Device test 1" is there. Close the private window afterwards.

## 4. The vault
1. **Settings → Enable encryption** with the throwaway passphrase.
2. Close Eva completely and reopen it.

   **Pass:** the lock screen shows and nothing else.
3. Unlock it.

   **Pass:** "Device test 1" is still there.
4. Add "Device test 2". Close completely, reopen and unlock.

   **Pass:** both records are there.
5. Turn encryption off, close and reopen.

   **Pass:** Eva opens with no passphrase.

## 5. Offline
1. Turn on airplane mode.
2. Open Eva.

**Pass:** it opens and shows your records.

## 6. Two tabs (laptop only, after the two-tab fix)
On 1.0.1 the later save wins, so skip this step until the two-tab fix (Claude's storage PR) is in the build you test.
1. Open Eva in two tabs.
2. Add a record in tab 1.
3. Then try to add one in tab 2.

**Pass:** tab 2 says Eva was changed in another tab, and offers Reload. After reloading, tab 2 shows tab 1's record.

## 7. iPhone only, a week later
Safari can clear a site's data after 7 days without a visit, unless the site is on the Home Screen. Leave Eva unopened
for 8 days, then open it from the icon.

**Pass:** "Device test 1" is still there.

## What to send back
For each device:
- the device and browser;
- the storage line from step 1;
- pass or fail for each step;
- a screenshot of anything odd.
