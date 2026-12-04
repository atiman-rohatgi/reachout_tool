# Reachout Tool

A personal Chrome extension for LinkedIn outreach. Open a person's Connect → Add a note box, click the extension icon, and it fills your saved note template with their first name and current company. You review the note and click **Send** yourself.

- You still choose who to contact.
- It never sends anything on its own.
- No AI writing: only the `{name}` and `{company}` blanks in your template change.
- It runs only on the tab you click it on, only when you click.

A later version (V2) will also open Connect → Add a note for you.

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

1. On a person's LinkedIn profile, click **Connect** (or **More → Connect**), then **Add a note**.
2. Click the Reachout Tool icon. The note box is filled and the popup shows **🟢 Filled: Jane · Acme**, then closes itself.
3. Read the note, fix anything that's off, and click **Send** yourself.

If the company didn't come from the top of the profile, the message adds "(company from Experience/headline, please check)".

### Red messages

| Message | What to do |
|---|---|
| open Connect → Add a note first | Open the note box, then click the icon again. |
| add your template in settings first | Paste and save a template (step 2). |
| couldn't find the name / company | The profile is unusual, or LinkedIn changed its page. See "When something breaks". |
| the note would be N characters (limit 300) | The name or company is very long. Fill the note by hand this time. |
| the note box didn't take the text | LinkedIn may have changed the note box. See "When something breaks". |
| Can't run on this page | Chrome doesn't let extensions run on `chrome://` pages and the Web Store. |

### Pausing

To turn the extension off without uninstalling it, open settings (gear) and switch on **Pause the extension**. Clicking the icon then only shows ⏸ Paused.

### After changing the code

Chrome doesn't pick up file changes by itself. Go to `chrome://extensions` and click the reload button (circular arrow) on the Reachout Tool card.

### When something breaks

LinkedIn changes its page from time to time, and finding things on the page is what breaks. Open the LinkedIn tab's console (**Cmd+Option+J** on Mac), type `Reachout` in the Filter box and click the icon again. Each `[Reachout]` line says what was looked for and what was found. All the lookups are in `selectors.js`, so that's the file to fix.

## Docs

- [PROJECT_SPEC.md](PROJECT_SPEC.md): what we're building and how, the build plan, and open questions
- [JOURNAL.md](JOURNAL.md): decisions made along the way, and why
