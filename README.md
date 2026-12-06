# Reachout Tool

A personal Chrome extension for LinkedIn outreach. On a person's profile, click the extension icon: it opens Connect → Add a note for you and fills your saved note template with their first name and current company. You review the note and click **Send** yourself.

- You still choose who to contact.
- It never sends anything on its own, and never clicks Send.
- No AI writing: only the `{name}` and `{company}` blanks in your template change.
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
- **Pause the extension**: on = clicking the icon only shows ⏸ Paused. Saves as soon as you flip it.
- **Also connect?** (on by default): on = it opens Connect → Add a note for you. Off = it only fills a note box you opened yourself (the V1 behavior). Saves as soon as you flip it.

### Red messages

| Message | What to do |
|---|---|
| invite already pending | You've already sent this person an invite. Nothing was clicked. (The Pending button is never clicked: on LinkedIn that offers to withdraw the invite.) |
| no Connect option (invite pending, already connected, or Follow-only) | No Connect was found in the top card or the More menu. Check the profile: you may have already invited or connected with them. If the More menu is left open, close it. |
| Add a note didn't appear after Connect | LinkedIn showed something else after Connect. Finish or close the dialog by hand. |
| the note box didn't appear after Add a note | Close the dialog and try again, or open Add a note yourself and click the icon. |
| still working on the last click | It's still clicking through from your previous click. Wait a few seconds. |
| open Connect → Add a note first | **Also connect?** is off: open the note box yourself, then click the icon again. |
| add your template in settings first | Paste and save a template (step 2). |
| couldn't find the name / company | The profile is unusual, or LinkedIn changed its page. See "When something breaks". |
| the note would be N characters (limit 300) | The name or company is very long. Fill the note by hand this time. |
| the note box didn't take the text | LinkedIn may have changed the note box. See "When something breaks". |
| Can't run on this page | Chrome doesn't let extensions run on `chrome://` pages and the Web Store. |

If LinkedIn asks for the person's email before connecting, the note is still filled, but LinkedIn won't send the invite until you enter the email.

### After changing the code

Chrome doesn't pick up file changes by itself. Go to `chrome://extensions` and click the reload button (circular arrow) on the Reachout Tool card.

### When something breaks

LinkedIn changes its page from time to time, and finding things on the page is what breaks. Open the LinkedIn tab's console (**Cmd+Option+J** on Mac), type `Reachout` in the Filter box and click the icon again. Each `[Reachout]` line says what was looked for, what was found, what was clicked and how long each wait took. All the lookups are in `selectors.js`, so that's the file to fix.

## Docs

- [PROJECT_SPEC.md](PROJECT_SPEC.md): what we're building and how, the build plan, and open questions
- [JOURNAL.md](JOURNAL.md): decisions made along the way, and why
