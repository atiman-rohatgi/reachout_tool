# Project Spec: Reachout Tool

Status: **agreed, ready to build V1** (no open questions). Decisions and the reasons behind them are logged in [JOURNAL.md](JOURNAL.md). Items still marked *(proposed)* are my recommendation, waiting for your yes.

---

## 1. Goal

Cut the copy, paste and edit work out of sending a personalized LinkedIn connection request.

**Today:** apply to a job → company page → People → pick hiring managers (usually 2–3 per company) → open their profiles in tabs → for each one: Connect (or More → Connect) → Add a note → paste template → change the name and company → Send.

**V1:** same up to the note box. Then, for each person: click the extension icon → the note is filled → review → Send.

**V2:** for each person: click the extension icon → it opens Connect → Add a note and fills it → review → Send. That's two clicks per person.

Every profile is read on its own. There's no batching by company: name and company are read fresh from each profile.

## 2. Versions

| Version | What it does |
|---|---|
| **V1** (building now) | You click Connect → Add a note yourself. Clicking the extension icon reads the first name and company and fills the template into the note box. |
| **V2** | The extension also clicks Connect (or More → Connect) and Add a note, with human-like pauses between clicks, then fills the note. It stops on pending, already connected, email required, or no Connect option. |
| **Later** | Several templates, with one chosen as the default (whichever you picked last stays the default). |

## 3. Scope

**In scope (V1)**
- One saved note template with `{name}` and `{company}` placeholders.
- A pause switch, to turn the extension off without uninstalling it.
- On click: read first name and current company, fill the template into the open note box, report filled (green) or failed (red).

**Out of scope (always)**
- Clicking Send.
- Finding or choosing people, or visiting profiles automatically.
- Running on any tab other than the one you clicked it on, or running without a click.
- AI-written text. Only the placeholders change; every other character of the template stays exactly as written.
- Sending any data anywhere.

## 4. Stack

| Part | Choice | Notes |
|---|---|---|
| Platform | Chrome extension, **Manifest V3** | The standard and only option: Chrome no longer accepts new extensions in the older format (V2). "Manifest" is the `manifest.json` file every extension has, which tells Chrome what the extension is and what it may do. |
| Language | **Plain JavaScript** | No TypeScript, no framework, no build step. Edit a file, reload the extension in `chrome://extensions`, test. |
| Storage | `chrome.storage.sync` | Holds the template and the pause setting. Syncs across Chrome installs where you're signed in. |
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
            │                                1. find the open note box
            │                                2. read first name + company
            └────────────────────────────    3. fill the template, report back
   template + pause setting live in chrome.storage.sync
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
└── icons/          # toolbar icons (16, 32, 48, 128 px)
```

This flat layout is the norm for small extensions without a build step. Larger ones add `src/` and `dist/` folders and a bundler, which this project doesn't need.

**Why `selectors.js` is its own file:** LinkedIn changes its page layout every so often, and when that happens, finding elements is what breaks. With every lookup in one file, a fix means editing one file. Lookups use visible text and accessibility labels rather than LinkedIn's scrambled CSS class names, which change all the time.

## 6. The popup

Clicking the icon opens a small panel at the top right, under the icon. It starts filling immediately; there's no separate Fill button.

- **Status line**, one short message:
  - 🟢 **Filled:** Jane · Acme
  - 🟢 **Filled:** Jane · Acme (company from headline, please check)
  - 🔴 **Not filled:** open Connect → Add a note first
  - 🔴 **Not filled:** couldn't find the name
  - ⏸ **Paused**
- **Settings button** (gear icon). It switches the popup to the settings view:
  - Template text box (saves when you click Save). Empty on first install, with the hint "Paste your template, using {name} and {company}". The template is stored only in Chrome's settings, never in the project files.
  - Pause switch
- Light, minimal look. Small text, nothing large or loud. Chrome's own popup, not see-through.

After a green result, the popup closes itself after about 1.5 seconds, so you can move straight on to the note or the next tab. After a red result it stays open until you click back on the page.

## 7. Behavior in detail (V1)

### 7.1 Before filling
- If the extension is paused → show "Paused", do nothing.
- Look for LinkedIn's open connection note box. If it isn't there (wrong page, or you haven't clicked Connect → Add a note yet) → red: "open Connect → Add a note first". The extension doesn't check the page address: if the note box is open, that's enough.

### 7.2 Reading the first name
- Source: the big name heading at the top of the profile (still on the page behind the Connect dialog).
- Remove: titles (Dr., Mr., Mrs., Ms., Prof.), anything after a comma ("Jane Doe, PhD"), credentials (PhD, MBA, …), emoji, pronouns, and nicknames in parentheses.
- First name = the first word left. For "Robert (Bob) Smith" → **Robert**.
- If no name is found → red, no fill.

### 7.3 Reading the company
Tried in this order; the first one found wins:
1. **"Current company" link** in the top section of the profile. Most reliable.
2. **Top entry in Experience.**
3. **Headline**, using the text after " at " or " @ " (e.g. "Engineering Manager at Acme" → Acme).

Then remove legal suffixes: Inc, LLC, Ltd, Corp, Corporation, Co, GmbH, PLC, etc. ("Acme, Inc." → "Acme").

If the company came from source 2 or 3, still fill, and add "(company from …, please check)" to the green message. If no company is found at all → red, no fill.

### 7.4 Filling
- Replace `{name}` and `{company}`. Nothing else in the template changes.
- Put the text into the note box the way typing or pasting would, so LinkedIn registers it and Send becomes clickable. (Setting the text alone isn't enough; the script must also send the "input" signal a browser sends when you type.)
- Leave the cursor in the note box so you can edit right away.
- Safety check: if the filled note is over 300 characters (the Premium limit), show red instead of letting LinkedIn cut it off. Your template is already under 300, so this only matters for very long company names.

## 8. V2: opening the dialog automatically

1. If a visible **Connect** button is there, click it. Otherwise open **More** and click **Connect** in the menu.
2. In the dialog, click **Add a note**.
3. Fill the note as in V1.

**Human-like pacing:** between each click, wait a random **0.7 to 1.6 seconds** *(proposed)*, roughly how long a person takes to read the next button, move the mouse and click. Each step also waits for the next button or dialog to actually appear first.

**Stop and report in red, without clicking anything else, when:**
- the invite is **pending** (already sent);
- you're **already connected** (1st-degree);
- there's **no Connect option** (e.g. Follow-only profiles);
- LinkedIn asks for the person's **email** before connecting.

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
- Some LinkedIn dialogs may be drawn in a separate, hidden part of the page (a "shadow root") that normal lookups don't search. The note-box lookup should search there too. Worth checking in Chrome's developer tools while building M3.

## 11. Testing
- **By hand, on real profiles:** load the extension unpacked, open Connect → Add a note on a few profiles, click the icon, and check the name, company and note. Then close the dialog instead of sending, unless you meant to send.
- **Profiles worth trying:** a plain name; a name with "Dr." or ", PhD"; a nickname in parentheses; a company with "Inc." or "LLC"; someone whose current job isn't the first Experience entry; a headline-only profile.

## 12. Build plan (milestones)

A milestone is a checkpoint: a small piece that works and can be tested on its own before the next one starts. Each builds on the one before, so if something breaks, you know it's in the newest piece.

**V1**

| # | Milestone | What gets built | Done when |
|---|---|---|---|
| M0 | Skeleton | `manifest.json`, an empty popup, icons | The extension loads in Chrome and clicking the icon opens the popup. |
| M1 | Settings | The settings view: template box, Save, pause switch | The template and pause setting save, and are still there after closing Chrome. |
| M2 | Reading the profile | `selectors.js` and the reading half of `fill.js` | Clicking the icon on a profile shows "Jane · Acme" in the popup (no filling yet), correct on ~10 different profiles. |
| M3 | Filling | The filling half of `fill.js`, green and red messages | With the note box open, clicking fills it correctly, Send becomes clickable, and each failure shows the right red message. |
| M4 | Wrap-up V1 | README setup steps, cleanup | You use it for real for a few days. |

**V2**

| # | Milestone | Done when |
|---|---|---|
| M5 | Opening the dialog | Handles Connect and More → Connect, then Add a note, with human-like pauses. |
| M6 | Stop cases | Stops with the right red message on pending, connected, email required and no Connect. |

**Later:** several templates with a default.

---

## Open questions

None right now. All questions so far are answered and logged in the journal.
