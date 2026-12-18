# Reachout Tool

A personal Chrome extension for LinkedIn outreach. On a person's profile, click the extension icon: it opens Connect → Add a note for you and fills your saved note template. You review the note and click **Send** yourself.

- You choose who to contact.
- It never sends anything on its own, and never clicks Send.
- No AI writing.
- It runs only on the tab you click it on, only when you click.
- Prefer to open Connect yourself? Turn off **Also connect?** in settings, and it only fills a note box you've opened.

## Setup

The extension isn't on the Chrome Web Store. You load it straight from this folder ("unpacked"). Nothing to install or build.

### 1. Load the extension

1. In Chrome, go to `chrome://extensions`.
2. Turn on **Developer mode** (switch at the top right).
3. Click **Load unpacked** and select this folder (`reachout_tool`) itself, not a file inside it.
4. A **Reachout Tool** card appears. If it shows a red **Errors** button instead, click it to see what went wrong.
5. Pin the icon: click the puzzle-piece icon next to the address bar, then the pin next to **Reachout Tool**.

### 2. Add your template

1. Click the Reachout Tool icon, then the gear.
2. Paste your note into the template box, using `{name}` for the first name and `{company}` for the company. For example: `Hi {name}, I just applied to {company} and …`
3. Click **Save**.

The template is stored in Chrome's own settings (synced to your Chrome profile), never in this folder. Everything except `{name}` and `{company}` is sent exactly as you typed it.

### 3. Use it

1. Open a person's LinkedIn profile and click the Reachout Tool icon.
2. The popup shows **⏳ Opening Connect…** while it clicks **Connect** (or **More → Connect**) and then **Add a note**, pausing 0.7–1.6 seconds before each click like a person would. This takes a few seconds.
3. The note box is filled and the popup shows **🟢 Filled: Jane · Acme**, then closes itself.
4. Read the note, fix anything that's off, and click **Send** yourself.

If the company didn't come from the top of the profile, the message adds "(company from Experience/headline, please check)".

Good to know:
- It reads the name and company **before** clicking anything. If either is missing, nothing is clicked.
- If the note box is already open (you opened it yourself), it just fills it, without clicking anything.
- If you close the popup while it's working, the steps still finish on the page.
- It only clicks this person's Connect (never one from "More profiles for you") and Add a note. If what it expects doesn't appear within 5 seconds, it stops, leaves the page as it is and shows red.

### Settings

Click the icon, then the gear. **← Back** returns to the status view.

- **Template**: your note, with `{name}` and `{company}`. Saved when you click **Save**; unsaved edits are dropped when you go back or the popup closes.
- **Pause the extension**: on = clicking the icon on a LinkedIn profile only shows ⏸ Paused. Job pages are still read. Saves as soon as you flip it.
- **Also connect?** (on by default): on = it opens Connect → Add a note for you. Off = it only fills a note box you opened yourself (the V1 behavior). Saves as soon as you flip it.
- **Google Sheet (job pages)**: the Apps Script link, secret word, tab name and columns for saving jobs. Saved with their own **Save** button, and stored only on this computer. See below.

## Saving jobs to a Google Sheet

On any page that isn't a LinkedIn profile (a job on LinkedIn, Greenhouse, Ashby, Workday, …), clicking the icon reads the job's **company** and **role** and shows them in the popup. Fix anything that's off (or type in a company the page didn't give), then click **Save**. The job is added as a new row in your sheet: company, role, and the word "link" linked to the job's page. The popup shows **🟢 Saved (row N)** and closes itself.

Nothing is sent until you click Save, and only to your own sheet. The LinkedIn profile side never sends anything anywhere.

### One-time setup

You need a Google Sheet with a tab for your jobs. By default the company goes in column B, the role in C and the link in E (you can change these).

**1. Keep the sheet private.** In the sheet, click **Share** and make sure **General access** is **Restricted**. The script below can add rows without the sheet being shared.

**2. Add the script.**
1. In the sheet, go to **Extensions → Apps Script**.
2. Delete what's in the editor, then paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs) from this folder.
3. Click the save icon.

**3. Set the secret word.** Make up a long, random word or phrase, like a password (for example, from a password manager). It stops anyone who only has the script's link from adding rows.
1. In the Apps Script editor, click **Project Settings** (the gear on the left).
2. Under **Script Properties**, click **Add script property**.
3. Property: `REACHOUT_SECRET_WORD`. Value: your secret word.
4. Click **Save script properties**.

**4. Publish the script as a web app.**
1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. **Execute as:** Me. **Who has access:** Anyone. (That lets the extension reach it without signing in. It still can't do anything without the secret word, and it can only add a row.)
4. Click **Deploy**, then **Authorize access** and pick your Google account.
5. Google shows "Google hasn't verified this app" (normal for your own script). Click **Advanced**, then **Go to … (unsafe)**, then **Allow**.
6. Copy the **Web app** link. It looks like `https://script.google.com/macros/s/<long-id>/exec`.

**5. Put the details in the extension.**
1. Click the Reachout Tool icon, then the gear.
2. Under **Google Sheet (job pages)**, paste the web app link, the same secret word, and the **tab name** exactly as it appears at the bottom of the sheet.
3. Check the **Company**, **Role** and **Link** columns (B, C and E by default).
4. Click that section's **Save**.

These are stored only in Chrome on this computer (not synced), never in this folder or git. Never paste the link or the secret word into a document, chat or commit.

**6. Try it.** Open a job page, click the icon, then **Save**. Check that the row appears and that "link" opens the job.

### Which row it writes to

Always the row right after the last one that has something in the company or role column. Other columns are ignored, so formulas or "link" already typed further down don't move it. Company and role are always written as plain text (a value starting with `=` never becomes a formula).

### Updating the script (same link)

After changing the script's code: **Deploy → Manage deployments**, click the pencil on your deployment, set **Version** to **New version**, and click **Deploy**. The link stays the same. (A *new deployment* would give a new link.)

### If the link leaks

1. **Deploy → New deployment** (as in step 4). This gives a new link.
2. Paste the new link into the extension's settings and click Save.
3. **Deploy → Manage deployments**, select the old deployment and **Archive** it. The old link stops working.

### Changing the secret word

Change it in both places: the script's **Script Properties** (step 3) and the extension's settings. No new deployment is needed.

### Red messages when saving

| Message | What to do |
|---|---|
| company and role are both empty | Type at least one of them. |
| settings missing: … | Fill in what's listed under **Google Sheet (job pages)** in settings. |
| the sheet refused the save (wrong secret word) | The word in settings doesn't match the script's Script Properties. Nothing was written. |
| the sheet's script has no secret word set (Script Properties) | Check that the link in settings is your sheet's web app link (a link to a different script gives this message too). Then check that `REACHOUT_SECRET_WORD` is in the script's Project Settings (step 3), spelled exactly. |
| tab "…" not found in the sheet | Fix the tab name in settings (it must match exactly). |
| the sheet rejected the data (check the columns in settings) | A column letter is wrong or doesn't exist in that tab. |
| the sheet was busy with another save; try again | Click Save again. |
| no connection, or the sheet took too long to answer | Check your internet connection and try again. |
| the sheet's script didn't answer properly | Check the link in settings, and that the web app's **Who has access** is **Anyone**. |
| the sheet's script failed | Something went wrong inside the script. Try again; if it keeps failing, check **Executions** in the Apps Script editor. |
| this page's address isn't a web link | The page isn't a normal web page, so there's no link to save. |
| Couldn't find the job on this page | The page has no job the extension can read. Add it to the sheet by hand. |


### After changing the code

Chrome doesn't pick up file changes by itself. Go to `chrome://extensions` and click the reload button (circular arrow) on the Reachout Tool card.


## Docs

- [PROJECT_SPEC.md](PROJECT_SPEC.md): what we're building and how, the build plan, and open questions
- [JOURNAL.md](JOURNAL.md): decisions made along the way, and why
