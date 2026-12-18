# Project Spec: Reachout Tool

Status: **V1 and V2 done** (V1: M0–M4, real-use check passed 2026-12-05. V2: M5 + M6 + the "Also connect?" switch, then M7, all built and tested 2026-12-05). LinkedIn's 2026-12-09 changes are fixed and tested. **V3 done:** M8 (reading jobs) built and tested 2026-12-16, M9 (saving to the Google Sheet through an Apps Script link, §14) built and tested 2026-12-17. Several templates is kept for later review. Decisions and the reasons behind them are logged in [JOURNAL.md](JOURNAL.md). Items still marked *(proposed)* are my recommendation, waiting for your yes.

---

## 1. Goal

Cut the copy, paste and edit work out of sending a personalized LinkedIn connection request.

**Today:** apply to a job → company page → People → pick hiring managers (usually 2–3 per company) → open their profiles in tabs → for each one: Connect (or More → Connect) → Add a note → paste template → change the name and company → Send.

**V1:** same up to the note box. Then, for each person: click the extension icon → the note is filled → review → Send.

**V2:** for each person: click the extension icon → it opens Connect → Add a note and fills it → review → Send. That's two clicks per person. A settings switch, **Also connect?**, turns this off to go back to V1.

Every profile is read on its own. There's no batching by company: name and company are read fresh from each profile.

## 2. Versions

| Version | What it does |
|---|---|
| **V1** (done) | You click Connect → Add a note yourself. Clicking the extension icon reads the first name and company and fills the template into the note box. |
| **V2** (done) | The extension also clicks Connect (or More → Connect) and Add a note, with human-like pauses between clicks, then fills the note. It stops on pending, already connected, email required, or no Connect option. Can be turned off with the **Also connect?** switch. |
| **V3** (done) | On any page that isn't a LinkedIn profile, read the role and company, let you edit them in the popup, and save them with the job's link to your Google Sheet. See §14. |
| **Later** | Several templates, with one chosen as the default (whichever you picked last stays the default). Not decided yet; kept for later review. |

## 3. Scope

**In scope (V1)**
- One saved note template with `{name}` and `{company}` placeholders.
- A pause switch, to turn the extension off without uninstalling it.
- On click: read first name and current company, fill the template into the open note box, report filled (green) or failed (red).

**In scope (V2)**
- On click, with the note box not open yet: open Connect (or More → Connect) → Add a note, then fill as in V1.
- Stop with red, without further clicks, when that can't be done safely (§8).
- An **Also connect?** switch in settings, on by default, to turn the automatic clicking off.

**Out of scope (always)**
- Clicking Send.
- Finding or choosing people, or visiting profiles automatically.
- Running on any tab other than the one you clicked it on, or running without a click.
- AI-written text. Only the placeholders change; every other character of the template stays exactly as written.
- Sending any data anywhere, except in V3: the company, role and job link you choose go to your own Google Sheet, only when you click Save. Nothing from LinkedIn profiles is ever sent. See §14.

## 4. Stack

| Part | Choice | Notes |
|---|---|---|
| Platform | Chrome extension, **Manifest V3** | The standard and only option: Chrome no longer accepts new extensions in the older format (V2). "Manifest" is the `manifest.json` file every extension has, which tells Chrome what the extension is and what it may do. |
| Language | **Plain JavaScript** | No TypeScript, no framework, no build step. Edit a file, reload the extension in `chrome://extensions`, test. |
| Storage | `chrome.storage.sync` | Holds the template, the pause setting and the "Also connect?" setting. Syncs across Chrome installs where you're signed in. |
| UI | Chrome's extension popup (the small panel under the toolbar icon) | Nothing is added to the LinkedIn page itself. See §6. |
| Dependencies | None | |
| Distribution | Loaded unpacked from this folder | Not on the Chrome Web Store. |
| Permissions | `activeTab`, `scripting`, `storage` | No permanent access to any website, LinkedIn included. See §5. |

## 5. How it fits together

The extension does nothing until you click its icon. Clicking the icon gives it temporary access to **that one tab only** (that's what the `activeTab` permission means). It runs its script there once, and that's it. No script sits in the background on LinkedIn or anywhere else.

```
 you click the toolbar icon
            │
            ▼
   popup opens (popup.html / popup.js)
     • if paused → show "Paused", stop
     • otherwise run the fill script in the current tab ──┐
            ▲                                             │
            │ result: filled / failed + reason            ▼
            │                              fill.js (+ selectors.js), in the LinkedIn tab
            │                                1. note box already open? → go to 4
            │                                   (switch off → red "open Connect → Add a note first")
            │                                2. read first name + company
            │                                3. V2: click Connect / More → Connect → Add a note
            └────────────────────────────    4. fill the template, report back
   template, pause, "Also connect?" live in chrome.storage.sync
```

### Files

```
reachout_tool/
├── manifest.json   # extension setup: name, icon, permissions, popup
├── popup.html      # the panel under the icon: status message + settings button
├── popup.css
├── popup.js        # runs the fill script, shows the result, handles settings
├── fill.js         # runs in the LinkedIn tab: read name/company, fill the note
├── selectors.js    # every way of finding things on LinkedIn's page, in one place
├── clean.js        # company-name cleanup (legal suffixes, brackets), shared by both modes (V3)
├── job.js          # job mode: read company, role and link from a job page (V3)
├── job-selectors.js # the job-site rules: LinkedIn jobs, Greenhouse (V3)
├── apps-script/Code.gs # the script pasted into your sheet (V3): adds one row, checks the secret word; no secrets in it
└── icons/          # toolbar icons (16, 32, 48, 128 px)
```

This flat layout is the norm for small extensions without a build step. Larger ones add `src/` and `dist/` folders and a bundler, which this project doesn't need.

**Why `selectors.js` is its own file:** LinkedIn changes its page layout every so often, and when that happens, finding elements is what breaks. With every lookup in one file, a fix means editing one file. Lookups use visible text and accessibility labels rather than LinkedIn's scrambled CSS class names, which change all the time.

## 6. The popup

Clicking the icon opens a small panel at the top right, under the icon. It starts filling immediately; there's no separate Fill button.

- **Status line**, one short message:
  - 🟢 **Filled:** Jane · Acme
  - 🟢 **Filled:** Jane · Acme (company from headline, please check)
  - ⏳ **Opening Connect…** (V2, while it clicks through; takes a few seconds)
  - 🔴 **Not filled:** no Connect option (invite pending, already connected, or Follow-only) (V2)
  - 🔴 **Not filled:** Add a note didn't appear after Connect (V2)
  - 🔴 **Not filled:** invite already pending (M7)
  - 🔴 **Not filled:** the note box didn't appear after Add a note (V2)
  - 🔴 **Not filled:** still working on the last click (V2; a second click while the first is still clicking through)
  - 🔴 **Not filled:** open Connect → Add a note first
  - 🔴 **Not filled:** couldn't find the name / couldn't find the company
  - 🔴 **Not filled:** add your template in settings first
  - 🔴 **Not filled:** the note would be N characters (limit 300)
  - 🔴 **Not filled:** the note box didn't take the text
  - 🔴 **Can't run on this page** (`chrome://` pages and the Chrome Web Store)
  - ⏸ **Paused**
- **Settings button** (gear icon). It switches the popup to the settings view:
  - **← Back** button at the top, which returns to the status view.
  - Template text box (saves when you click Save, exactly as typed). Empty on first install, with the hint "Paste your template, using {name} and {company}". The template is stored only in Chrome's settings, never in the project files. Edits not saved with Save are discarded when you go back or the popup closes.
  - Pause switch (saves as soon as you flip it)
  - **Also connect?** switch, on by default (saves as soon as you flip it). Off = V1 behavior: the extension only fills a note box you opened yourself.
- Light, minimal look. Small text, nothing large or loud. Chrome's own popup, not see-through.

After a green result, the popup closes itself after about 1.5 seconds, so you can move straight on to the note or the next tab. After a red result it stays open until you click back on the page.

## 7. Behavior in detail (V1)

### 7.1 Before filling
- If the extension is paused → show "Paused", do nothing.
- Look for LinkedIn's open connection note box. If it isn't there (wrong page, or you haven't clicked Connect → Add a note yet) → red: "open Connect → Add a note first". The extension doesn't check the page address: if the note box is open, that's enough.

### 7.2 Reading the first name
- Source: the name heading in the profile's top card (still on the page behind the Connect dialog). Cross-check against the Connect button's label, "Invite *Full Name* to connect". If the two disagree, the heading wins and a warning goes to the console; if the heading gives nothing, the label is used. See §13 for where both are found.
- Remove: titles (Dr., Mr., Mrs., Ms., Prof.), anything after a comma ("Jane Doe, PhD"), credentials (PhD, MBA, …), emoji, pronouns, and nicknames in parentheses.
- First name = the first word left. For "Robert (Bob) Smith" → **Robert**.
- If no name is found → red, no fill.

### 7.3 Reading the company
Tried in this order; the first one found wins:
1. **Company line in the top card:** the company shown on the right of the top section, above the school. Most reliable. On the current layout it isn't a link and has no "Current company" label; see §13 for how to find it. People can hide it in their own settings, which is why there are backups.
2. **Top entry in Experience.**
3. **Headline**, using the text after " at " or " @ ", cut at the first separator (`|`, `•`, `·`, `,`, `–`, `—`, ` - `, `(`). E.g. "Engineering Manager at Acme | Hiring" → Acme.

If the top-card line shows several current jobs ("Acme + 2 more"), only the first company is kept. Anything in brackets is removed ("Acme Research (ARC)" → "Acme Research").

Then remove legal suffixes: Inc, LLC, Ltd, Corp, Corporation, Co, GmbH, PLC, etc. ("Acme, Inc." → "Acme").

If the company came from source 2 or 3, still fill, and add "(company from …, please check)" to the green message. If no company is found at all → red, no fill.

### 7.4 Filling
- If no template is saved, show red ("add your template in settings first") and do nothing else.
- Replace `{name}` and `{company}`. Nothing else in the template changes.
- If the note box already has text, it's replaced. Clicking the icon again simply refills, and any edits made in the box are lost.
- Put the text into the note box the way typing or pasting would, so LinkedIn registers it and Send becomes clickable. Since 2026-12-09 the note box is a rich-text editor, not a textarea (§13), so this means selecting its contents and inserting text, not setting a value. (Setting the text alone isn't enough; the script must also send the "input" signal a browser sends when you type.)
- Leave the cursor in the note box so you can edit right away.
- Safety check: if the filled note is over 300 characters (the Premium limit), show red instead of letting LinkedIn cut it off. Your template is already under 300, so this only matters for very long company names.

## 8. V2: opening the dialog automatically

Order of steps when you click the icon:

1. **Paused** → "Paused", stop. **No template** → red, stop. (Same as V1.)
2. **Note box already open** → skip straight to filling (step 6), same as V1, whatever the switch says.
3. **"Also connect?" is off** → red "open Connect → Add a note first", stop. (Same as V1.)
4. **Read first name and company first, before any click.** If either can't be found, or the filled note would be over 300 characters → red, and nothing has been clicked.
5. **Open the dialog:**
   - **(M7)** If the top card shows a visible **Pending** button, stop right away with red "invite already pending". Nothing is clicked, and the Pending button itself is **never** clicked: on LinkedIn, clicking it offers to withdraw the invite.
   - If this person's **Connect** link is in the top card, click it. Otherwise click **More** in the top card, wait for the menu, and click the **Connect** item that appeared in it. (The More → Connect case is partly captured: see §13, "More menu" and "Not captured yet".)
   - In the dialog that opens, click **Add a note**. If the note box appears straight away instead, skip this click.
6. **Fill the note** as in V1, then green or red.

While steps 5–6 run, the popup shows "Opening Connect…". If you click away and the popup closes mid-way, the steps still finish in the page; only the status message is lost.

**Human-like pacing:** between each click, wait a random **0.7 to 1.6 seconds**, roughly how long a person takes to read the next button, move the mouse and click. Each step also waits for the next button or dialog to actually appear first.

**Stop and report in red, without clicking anything else, when:**
- the invite is **pending** (already sent);
- you're **already connected** (1st-degree);
- there's **no Connect option** (e.g. Follow-only profiles).

**Email asked: not a stop case** (decided 2026-12-05, after seeing it live). When LinkedIn asks for the person's email, its dialog still offers Add a note, so the extension fills the note as usual. LinkedIn won't let the invite be sent until the email is entered, so nothing goes out by mistake. It fails safely, so no special handling is needed.

**The safety rule behind the stop cases:** V2 only clicks what it positively recognizes, and nothing else:
- **This person's Connect:** the top-card Connect link, or the Connect item in the More menu that appeared after it clicked More. Never a Connect from "More profiles for you" or anywhere else.
- **Add a note** in the dialog that opened after that click.

If the next expected thing doesn't appear within 5 seconds, it stops, leaves the page as it is, and shows red saying what it was waiting for. No samples were captured for the three cases above (decided 2026-12-05), so they're covered by this rule: pending, already connected and Follow-only all show up as "no Connect found", with the red message *no Connect option (invite pending, already connected, or Follow-only)*.

**Pending (M7):** before M7, a pending invite was caught by this rule but slowly (about 5 seconds, opening More and waiting for a Connect that never appears), with the vaguer message. M7 recognizes the Pending button first, so it stops at once with "invite already pending" and doesn't open More. The check runs after the name, company and 300-character checks, so "Opening Connect…" never flashes up. The refuse-to-click rule covers anything labelled Send or Pending.

**If the note box is already open** when you click the icon, it skips straight to filling, the same as V1.

M5 and M6 are built together (decided 2026-12-05).

## 9. Not getting flagged by LinkedIn

Nothing can guarantee LinkedIn won't notice. But it's worth knowing what LinkedIn can and can't see, and this design keeps the visible footprint small:

| What LinkedIn could look for | This tool |
|---|---|
| **Known extensions.** LinkedIn reportedly checks for files belonging to known automation extensions. | It's private and not on any list. It also exposes no files for a page to probe. |
| **Changes to its page.** Extra buttons or panels added to the page. | Nothing is added. The status shows in Chrome's popup, outside the page. |
| **Calls to its servers.** Extensions that pull data from LinkedIn's APIs. | None. It only reads what's already on screen. |
| **Speed.** Clicks faster than a person could make them. | V1 makes no clicks. V2 waits 0.7–1.6 s between clicks. Filling the note is instant, which looks the same as you pasting your template today. |
| **Script clicks.** Browsers mark clicks made by a script as not from a real user. | V1: none. V2: yes. Unknown whether LinkedIn checks. That's the main extra risk of V2. |
| **Volume and patterns:** invites per day and week, how many are ignored or marked "I don't know this person". | Most likely what LinkedIn actually watches. That's in your hands: ~10 a day, to people relevant to your job search. |

## 10. When LinkedIn changes its layout
- Symptoms: red "couldn't find …" messages, a wrong name or company, or nothing happening.
- Fix: update `selectors.js`. To help, `fill.js` logs each step to the developer console (what it searched for and what it found).
- The Connect dialog is drawn in a separate, hidden part of the page (a "shadow root") that normal lookups don't search. Confirmed from the sample; see §13.

## 11. Testing
- **Saved samples:** `test-pages/` holds real LinkedIn pages saved by hand (full page HTML, element paths, screenshots). It's in `.gitignore` because it contains other people's profiles. Never commit it or copy its contents into code.
- **By hand, on real profiles:** load the extension unpacked, open Connect → Add a note on a few profiles, click the icon, and check the name, company and note. Then close the dialog instead of sending, unless you meant to send.
- **Profiles worth trying:** a plain name; a name with "Dr." or ", PhD"; a nickname in parentheses; a company with "Inc." or "LLC"; someone whose current job isn't the first Experience entry; a headline-only profile.

## 12. Build plan (milestones)

A milestone is a checkpoint: a small piece that works and can be tested on its own before the next one starts. Each builds on the one before, so if something breaks, you know it's in the newest piece.

**V1**

| # | Milestone | What gets built | Done when | Status |
|---|---|---|---|---|
| M0 | Skeleton | `manifest.json`, an empty popup, icons | The extension loads in Chrome and clicking the icon opens the popup. | ✅ 2026-12-02 |
| M1 | Settings | The settings view: template box, Save, pause switch | The template and pause setting save, and are still there after closing Chrome. | ✅ 2026-12-02 |
| M2 | Reading the profile | `selectors.js` and the reading half of `fill.js` | Clicking the icon on a profile shows "Jane · Acme" in the popup (no filling yet), correct on ~10 different profiles. | ✅ 2026-12-03 |
| M3 | Filling | The filling half of `fill.js`, green and red messages | With the note box open, clicking fills it correctly, Send becomes clickable, and each failure shows the right red message. | ✅ 2026-12-03 |
| M4 | Wrap-up V1 | README setup steps, cleanup | You use it for real for a few days. | ✅ 2026-12-05 |

**V2**

| # | Milestone | Done when | Status |
|---|---|---|---|
| M5 | Opening the dialog | Handles Connect and More → Connect, then Add a note, with human-like pauses. The **Also connect?** switch turns it on and off. | ✅ 2026-12-05 |
| M6 | Stop cases | Stops with the right red message, and no further clicks, on pending, connected, email required and no Connect. | ✅ 2026-12-05 |

M5 and M6 (and the switch) are built and tested together.

| # | Milestone | Done when | Status |
|---|---|---|---|
| M7 | Faster pending stop | On a pending invite: red "invite already pending" at once, More not opened, nothing clicked (Pending never clicked). Other profiles behave exactly as before. | ✅ 2026-12-05 |

**Later:** several templates with a default. Not decided yet; kept for later review.

## 13. LinkedIn page notes

What real profile pages showed. Profile 1: Connect visible, captured 2026-12-02. Profile 2: Connect under More, captured 2026-12-03. Then LinkedIn changed things around 2026-12-09 (see "Changes seen 2026-12-09" below; console logs and dialog screenshots in `test-pages/2026-12-09/`). Both use LinkedIn's newer profile layout, dark theme, English. Recheck these whenever something stops working. Examples below use made-up names.

**General**
- **CSS class names are scrambled** (e.g. `ifxjri ifxjw5 …`) and change between LinkedIn releases. Never use them. Confirmed: between the two captures, one day apart, every class name's prefix changed (`ifx…` → `i5r…`).
- **Generated ids** like `_r_88_` are also created fresh on each load. Never use them either.
- **More stable hooks:** `aria-label` text, `href` patterns, `id` values and LinkedIn's `componentkey` attributes. Many of these end in a readable name (e.g. `…Topcard`, `…ExperienceTopLevelSection`), so match on the end of the value, not the full string, which contains a per-person ID.
- **Hidden duplicates:** the page contains duplicate text for other layouts that isn't shown on screen. The sample has both "· 1st" and "· 2nd", and the company appears both under the headline and on the right. Always search inside the specific block (top card, Experience), never the whole page, and prefer the visible copy.

**Top card** (the block with the photo, name and buttons)
- The block's `componentkey` ends in `Topcard`.
- **Name:** the `<h2>` inside the top card, holding the full name. A `<p>` with the name also exists in a small header elsewhere on the page; don't use that.
- **Headline:** a `<p>` right after the name/degree lines, e.g. "Recruiter at Acme" or "Talent Operations @ Acme" (both forms seen). Profile 2 also has a hidden "Acme · University of Somewhere" line after it; the visible-first rule skips it.
- **Company (right side):** a clickable block containing a small icon whose `id` starts with `company-accent`, followed by the company name in a `<p><span>`. The school line below it uses an icon whose `id` starts with `school-accent`. Use the `company-accent` icon to tell which line is the company.
- **Connect:** a link (`<a>`, not a button) with `aria-label="Invite Jane Doe to connect"`. Until 2026-12-08 its `href` contained `/preload/custom-invite/?vanityName=`; **since 2026-12-09 the `href` is just the person's profile URL**, so don't rely on the `href`. Its `componentkey` looks like `ConnectButtonstate:invitation:urn:li:member:<id>_connect`. The label carries the full name, which is useful as a cross-check. Other people's Connect links on the page ("More profiles for you") have the same kind of label, so only look inside the top card.
  - **Connect isn't always there.** On profile 2 (3rd-degree, with **Message · Follow · More** as the buttons), the top card has no Connect link at all, not even a hidden copy. So the name cross-check from the Connect label isn't available on those profiles, and the heading alone is used (V1 already handles this). For V2, "no Connect link in the top card" means: look under More.
- **More:** a `<button type="button" aria-label="More" aria-expanded="false">` with a "…" icon (`id="ellipses-horizontal-fill-small"`). The label is also used elsewhere (e.g. the top navigation's menu), so only look inside the top card. `aria-expanded` is presumably `"true"` while the menu is open (not confirmed).
- **Follow:** `<button aria-label="Follow Jane Doe">` on profiles where Follow replaces Connect.

**More menu (V2)**
- The menu **isn't in the page until More is clicked**. It's then added outside the top card, in a container with a generated id (`_r_88_` in the capture), so it can't be found by id, and lookups must not be limited to the top card.
- Items seen, in order: Send profile in a message · Save to PDF · **Connect** · Report *First name* · Block *First name* · About this member.
- The **Connect** item is a link (`<a>`) whose visible text is a `<p>Connect</p>`. Seen 2026-12-09 (from the extension's log): `href` = the person's profile URL, `aria-label="Invite Jane Doe to connect"`, `role="menuitem"`, `componentkey="ConnectButtonstate:invitation:urn:li:member:<id>_connect"`.
- The "Report *First name*" item shows LinkedIn's own idea of the first name, a possible extra cross-check in V2.

**Experience section**
- Its `componentkey` ends in `ExperienceTopLevelSection`. It's loaded later than the top card ("lazy"), so it may not exist yet.
- Each job is a block whose `componentkey` starts with `entity-collection-item`. The first one is the top entry.
- Each entry's company logo has `role="img"` and `aria-label="Acme logo"`, the cleanest source for the company name.
- The first entry's text runs: job title, company, dates, location. People with several roles at one company may be grouped differently. Not seen in the sample yet.

**Changes seen 2026-12-09**
- **Connect `href` changed** (see Top card above). The extension required `/preload/custom-invite/` in the `href`, so it stopped finding the top-card Connect, fell back to More, and found no Connect there. Same reason the name cross-check from the Connect label now says "not found".
- **The Connect dialogs were restyled and moved.** Same titles and buttons, but the step 2 dialog now has a "Premium" bar at the top and the `0/300` counter sits inside the note box.
  - **Where (confirmed from the JS path):** the step 1 dialog is now a native `<dialog>` element in the normal page, under `#root`, **not** in `#interop-outlet`'s shadow root.
  - **Add a note is now a link:** an `<a>` holding `<span>Add a note</span>`, not a `<button>`. The extension only looked at buttons, which is why it waited 5 s and gave up even though the dialog was open.
  - **Class names changed again** (`mqx…` now).
  - **Note box: no longer a `<textarea>`** (confirmed from the JS path and outerHTML). It's now a rich-text editor inside the same `<dialog>` under `#root`: a `<div contenteditable="true" role="textbox" aria-placeholder="Ex: We know each other from...">` holding a `<p>`. (The editor is the open-source Tiptap/ProseMirror library, so the div also has `class="tiptap ProseMirror …"`. Those two class names come from the library, not LinkedIn's scrambled ones, but the lookup should still rely on `role`, `contenteditable` and `aria-placeholder`.)
  - **Filling it is different from a textarea:** there's no `.value`, `.select()` or `setSelectionRange()`. Text has to go in the way typing or pasting would (select the editor's contents, then the browser's insert-text command, or a paste event carrying the text), and the check afterwards reads the editor's text instead of `.value`. Setting the HTML directly would likely be undone by the editor.
  - **Other things on the page that could be mistaken for it:** the page holds about five `<dialog>` elements at once (only one open), and a same-origin iframe contains an unrelated `<textarea>`. So the lookup should search the open `<dialog>` first and only accept a box inside the dialog titled "Add a note to your invitation", or one with that placeholder.

**Connect dialog (V1 depends on this)**
- Step 1 dialog: "Add a note to your invitation?" with **Add a note** and **Send without a note** buttons.
- Step 2 dialog: "Add a note to your invitation" with the note box (placeholder "Ex: We know each other from…"), a `0/300` counter, and **Cancel** / **Send**. Send stays disabled until there's text.
- **Until 2026-12-08, the dialog lived inside a shadow root** (since 2026-12-09 it's a `<dialog>` in the page; see "Changes seen 2026-12-09"). The page has `<div id="interop-outlet">`, and the dialog was inside its `shadowRoot`. The note box is the `<textarea id="custom-message">` in there. A normal `document.querySelector('#custom-message')` won't find it; the lookup must go through `#interop-outlet`'s `shadowRoot`. This is also why the saved HTML doesn't contain the dialog.

**Not captured yet** (none of this blocks anything now: V2 works without it. Only worth doing if something breaks or a red message needs to be clearer.)
- From a Connect-under-More profile:
  - the open **More menu's HTML**, to see its container and the Connect item's attributes (`href`, `aria-label`, `role`);
  - the **Add a note** button in the first dialog (JS path and outerHTML), not captured on either profile;
  - the **note box** after More → Connect, to confirm it's the same `#interop-outlet` shadow root as on profile 1.
- V2 stop cases: the exact **Pending** element (M7 finds it by visible text "Pending" or an aria-label starting with "Pending", and logs its tag, text, aria-label and href to the console, but that output isn't recorded here yet), a 1st-degree connection, a Follow-only profile (no Connect even under More).
- A profile with several roles at the same company, or with the top-card company hidden (only matters for backup company sources 2 and 3).

## 14. V3: save job listings to a Google Sheet

Decided 2026-12-16 (see the journal). **M8 (reading jobs) done and tested 2026-12-16. M9 (saving) done and tested 2026-12-17.**

### 14.1 What it does
- **One click, two modes, decided by the page:**
  - **LinkedIn profile** (`linkedin.com/in/…`): the connection steps, exactly as today (V1/V2).
  - **Any other page**, LinkedIn job listings included: look for the job.
- **Job found:** the popup shows **Company** and **Role** as editable fields, plus a **Save** button (from M9). The **link isn't shown**: it's taken from the page's address (cleaned for LinkedIn) and saved along with them. If only one of company and role is found, the other is left blank to fill in.
- **Nothing found:** the popup only says "couldn't find the job on this page". No fields, no Save; that job goes into the sheet by hand (decided 2026-12-16).
- **Save:** sends company, role and link to your sheet, which adds them as a new row with the word "link" linked to the job's address. It sends what's in the two fields as you left them, so a company the page didn't give can be typed in first. Saving with one field empty is allowed; Save is blocked only when both are empty. Green "Saved" on success, then the popup closes itself as on LinkedIn; red with the reason on failure, and the popup stays open.
- **No duplicate check:** every Save adds a row. The sheet already flags duplicates itself.
- Nothing is sent until you click Save.

### 14.2 Reading the job page
1. First, the job details many sites hide in the page for Google's job search (structured data describing the posting: title, company, and so on).
2. Then a site rule, one per site on your list, kept in one file the way `selectors.js` is for LinkedIn. Built from the page captures you'll share.
3. Otherwise blank.

**Job sites (Q-V3b, 2026-12-16):** LinkedIn, Greenhouse, Ashby, Workday. Rippling is used rarely and is left out for now. The three public sites were checked directly on one real job page each (the docs chat opened them in a browser, no sign-in needed):

| Site | Hidden job details (`JobPosting`) | Role | Company | Notes |
|---|---|---|---|---|
| **Ashby** (`jobs.ashbyhq.com`) | ✅ Present | its `title` | its `hiringOrganization.name` | The title had a trailing space: trim. Page title also reads "Role @ Company". |
| **Workday** (`*.myworkdayjobs.com`) | ✅ Present, once the page has loaded (it fills itself in after a moment) | its `title` | its `hiringOrganization.name`, **only if it matches the address**; otherwise the company's name from the address (see below) | The title came HTML-escaped (`AI &amp; Automation…`): decode entities. The company came as "Acme, Inc.": strip legal suffixes the same way as for LinkedIn. Backup: the element with `data-automation-id="jobPostingHeader"` holds the role. |
| **Greenhouse** (`job-boards.greenhouse.io`) | ❌ None | the page's `<h1>` (also `og:title`) | from the page title, which reads "Job Application for *Role* at *Company*": the text after the last " at " | Needs a small site rule. The logo's alt text ("Acme Logo") is a backup for the company. |
| **LinkedIn jobs** (`linkedin.com/jobs/…`) | ❌ None (checked 2026-12-16 from a capture: a search for "JobPosting" only matches LinkedIn's internal ids inside links, not the hidden job details) | 1. The browser tab title, which reads "*Role* \| *Company* \| LinkedIn": everything before the second-to-last " \| ". 2. Backup: the first `<p>` after the company link at the top of the job | 1. The company link at the top of the job: `<a href="…/company/…" aria-label="Company, Acme.">`, so strip "Company, " and the final ".". 2. Backup: the logo's label "Company logo for, Acme.". 3. Backup: the tab title | Needs a site rule. **Link:** cleaned to `https://www.linkedin.com/jobs/view/<id>/`, dropping the tracking parts (`refId`, `trackingId`, …). The id comes from the address (`/jobs/view/<id>` or `currentJobId=<id>`), with the job block's `componentkey` (`JobDetails_ManageJobBanner_<id>`) as a backup. |

Embedded Greenhouse/Ashby boards on a company's own careers site weren't checked; they can be added later if they come up.

**Workday company (found 2026-12-17):** Workday's hidden company name isn't reliable. On one page it was empty, and on another it was the company's legal entity, an unfamiliar truncated name, not the brand. The page itself doesn't show the company anywhere else (the logo's text is "search for jobs", the header says "Careers"). What is reliable is the start of the address: `<company>.wd5.myworkdayjobs.com`, the company's Workday name. So for Workday (decided, built and tested 2026-12-17):
- Take the company's Workday name from the address (the part before `.wd…`).
- Use the hidden company name only if, compared without spaces, punctuation or capitals after the usual cleanup, one starts with the other (a page whose hidden name was "Acme, Inc." at `acmeinc.wd1…` still gives "Acme").
- Otherwise, or if it's empty, use the address name with a capital first letter ("acme" → "Acme").
- The popup notes "company from the web address, please check" under the Company box when that happens, since some companies use a short code there.

**LinkedIn job page notes** (capture in `test-pages/jobs/`, a job opened from a search, 2026-12-16):
- As on profiles, class names are scrambled (`dpf…` this time) and change often: never use them. Same goes for `#workspace`-based paths.
- The tab-title format ("Role | Company | LinkedIn") is the simplest source, but it was only seen on the single-job view. On the search page, with the job shown next to the results list, the title may describe the search instead, so the rule should check that the title's company matches the company link before trusting it.
- The page also holds many other jobs' ids (`currentJobId=…` links for similar jobs), so the job id must come from the address, or from this job's own block, never from the first id found in the page.

### 14.3 Connecting to the sheet: Apps Script link
- **What it is:** a small script attached to your sheet, published as a web link ("web app"). The extension sends each saved job to that link, and the script writes the row. The script's code lives in the project (without the link); you paste it into the sheet's Apps Script editor once.
- **The script only writes, never reads.** Since there's no duplicate check, the link can't be used to read anything from your sheet. Anyone who has it could add rows, which is why it stays private.
- **Where the link is kept:** pasted into the extension's settings and stored only on this computer (Chrome's local storage, not synced across computers), never in the project files or git.
- **If the link leaks:** in the Apps Script editor, create a **new deployment** (which gives a new link), paste the new link into settings, and **archive the old deployment**, which switches the old link off. Editing the existing deployment keeps the same link, so it has to be a new one.
- **Which columns (decided):** whoever installs the extension chooses, in its settings, which column gets the **company**, which the **role** and which the **link**. The choices are sent along with each save, so changing them never means editing the script. The link column always shows the word "link", linked to the job's address. Defaults, from your sheet (2026-12-17): **company → B, role → C, link → E**. The **tab name** is also set in settings, with no default: it must be filled in before saving, so a save never lands on the wrong tab. It isn't written into the code.
- **How the link is written (decided 2026-12-17):** as the word "link" with the address attached to it (the same as Insert link; the formula bar shows just "link"), matching the existing rows. Not a `=HYPERLINK(…)` formula. Rows below already have "link" typed in E; the script writes "link" with the address into the new row's E cell either way.
- **Which row (decided 2026-12-17):** always the row right after the last row that has something in the company or role column. Other columns are ignored when finding it, because they may be filled further down: your sheet has formulas in G and H (its own duplicate flags), and the word "link" may already sit in E. The extension never reads or touches G and H.
- **Anyone can use it with their own sheet:** each person sets up their own sheet, pastes the same Apps Script into it, and puts their own link, columns and secret word in the extension's settings. The README gets these setup steps in M9.

**Never written down anywhere but the two settings (rule).** The actual Apps Script link and secret word never go into the docs, the code, a commit, a log line or a chat. The docs only describe that they exist. The project is on GitHub.

**Secret word (decided 2026-12-16)**
- You make up a word or phrase, ideally long and random like a password, and put it in two places:
  1. **The script's settings** in the sheet (Apps Script's "Script properties"), not in the script's code. So the code can be shared and kept in the project without the secret.
  2. **The extension's settings** (a field next to the link), stored only in Chrome on this computer, like the link. Not synced to your Google account.
- Every Save sends the word inside the request along with company, role and link, never in the link itself, since addresses end up in logs and history.
- The script checks it first. If it's missing or wrong, it writes nothing and answers with an error, and the popup shows red "the sheet refused the save (wrong secret word)".
- **Changing it:** edit it in both places. No new deployment is needed, because the script reads it fresh on every save.
- **What it protects against:** someone who has only the link. It doesn't protect against someone who can use your Chrome profile, since both are stored there. That's fine for this.

### 14.4 What V3 changes in today's rules
- **Data leaves the browser for the first time:** only to your own sheet's Apps Script link, only company, role and link, only when you click Save. The LinkedIn profile side keeps its rule of no network requests at all.
- **New permission:** access to Google's Apps Script addresses (`script.google.com`, and `script.googleusercontent.com`, which the link hands off to). Nothing else new: `activeTab` already lets the extension read whichever page you click it on.
- **Settings grows:** the Apps Script link and secret word (both stored only on this computer), and the company, role and link columns. No "Check connection" button for now (kept as a later idea); a first test save shows whether the setup works.
- **Pause** only stops the LinkedIn profile steps; job pages are still read while paused (decided during M8, see the journal).

### 14.5 Build plan

| # | Milestone | Done when | Status |
|---|---|---|---|
| M8 | Two modes + reading jobs | Clicking the icon on a profile does the LinkedIn steps exactly as today. On any other page, the popup shows the company and role (editable) read from the page, or "couldn't find the job on this page". Works on all four sites in §14.2: hidden job details first, then the site rules for LinkedIn jobs and Greenhouse. The link is worked out (cleaned for LinkedIn) and shown only in the console log. No Save yet. | ✅ 2026-12-16 |
| M9 | Saving to the sheet | Settings take the Apps Script link, secret word (both stored locally) and the three columns (this is where you set which column gets company, role and link). The Apps Script is in the project, with setup steps in the README. Save adds a row with "link" linked to the job; a wrong secret word is refused. Green / red result. | ✅ 2026-12-17 |

The site rules, first planned as M10, are part of M8 now that all four sites are checked.

---

## Open questions

M9 answers are in the journal (2026-12-17). None left open.

**Later ideas for V3:** tell you in the popup when a job is already in the sheet (your G/H flags); a "Check connection" button in settings.
