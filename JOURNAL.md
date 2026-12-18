# Journal

A log of decisions for this project: what was decided, why, and what else was considered. Newest entries go at the bottom of each day. Questions that are still open are listed in [PROJECT_SPEC.md](PROJECT_SPEC.md#open-questions); when one gets answered, it moves here.

---

## 2026-12-02

### Build it as a Chrome extension
**Decision:** The tool is a self-built Chrome extension, used only by me.
**Why:** It runs inside the LinkedIn page, so it can read the profile and fill the note directly. It's free, needs nothing else installed, and a private extension won't be on LinkedIn's list of known automation extensions.
**Considered:**
- Keyboard Maestro: real mouse clicks, but paid and fragile (image matching). Set aside.
- AppleScript / Shortcuts: free, but clumsy for this.
- Playwright / Selenium: highest chance of being detected. Rejected.
- Text expander: template only, no name/company fill. Kept as a fallback.

### Choosing who to contact stays manual
**Decision:** I keep picking the hiring managers myself. The tool only helps once I'm on someone's profile.
**Why:** That's the part that needs judgment. It also keeps volume low and the behavior human.

### The extension never sends
**Decision:** The extension never clicks **Send**. I read every note and send it myself.
**Why:** About 1 in 10 notes needs a fix (wrong company, odd name). Sending by hand also lowers the LinkedIn risk.

### No AI writing
**Decision:** The note is my own template with blanks filled in. No generated text.
**Why:** The message is already written and works. Predictable output is easier to check.

### Fill-in data: first name and company
**Decision:** The template has two blanks: first name and current company. Company comes from the top Experience entry, with the headline as a backup. (The exact order of sources is a proposal in the spec.)
**Why:** Those are the only parts of my message that change from person to person.

### Keep volume low
**Decision:** Target about 10 invites a day, reviewed and sent by hand, with small random delays between any clicks the extension makes.
**Why:** LinkedIn's detection seems to look mostly at behavior: volume, speed, patterns, the weekly invite cap, and ignored or "I don't know this person" responses.

### How the work is split
**Decision:** I write the code in VS Code with a separate Claude chat there. The Claude session in this folder keeps the docs (README, spec, journal) and reads the code to keep track of progress. It doesn't write code.
**Why:** I want to build it myself.

### Project docs
**Decision:** Three docs: `README.md` (what it is, setup later), `PROJECT_SPEC.md` (stack, design, open questions) and this journal.

---

## 2026-12-02: first spec review

### Each profile is read on its own
**Decision:** Name and company are read fresh from every profile. No batching by company.
**Why:** It's usually 2–3 people per company, not 10. Reading each profile is simpler and avoids carrying a wrong company over to the next person.

### V1 is fill-only; automatic clicking is V2
**Decision:** In V1 I click Connect → Add a note myself, then click the extension to fill the note. V2 adds the extension clicking Connect / More → Connect / Add a note.
**Why:** Get the core (reading the profile, filling the note) working and trusted first, then add automation.
**Considered:** Doing both at once, with a switch to turn clicking off.

### Stack: Manifest V3, plain JavaScript, no dependencies, loaded unpacked
**Decision:** As proposed. Not published on the Chrome Web Store.
**Why:** Manifest V3 is the only format Chrome accepts for new extensions. Plain JavaScript means no build step. It's a personal tool.
**Considered:** TypeScript. Not worth the compile step for a project this size.

### Started from the toolbar icon only
**Decision:** Clicking the toolbar icon starts it.

### Runs only on the tab it was clicked on
**Decision:** The script runs in the current tab only, only when I click the icon. Uses Chrome's `activeTab` permission, so the extension has no standing access to LinkedIn or any other site.
**Why:** It's a tool for the page I'm on. It also means nothing runs on LinkedIn in the background.
**Considered:** A script that loads on every LinkedIn page and checks the address. Not needed.

### Status shows in a popup, not on the LinkedIn page
**Decision:** Clicking the icon opens a small popup under it: one status line (green "Filled", red "Not filled" with a reason) and a settings button. Nothing is added to LinkedIn's page.
**Why:** It's small and quiet, and adds nothing to the page that LinkedIn could notice.
**Considered:** A banner drawn on the LinkedIn page. Dropped.

### Settings: just the template and a pause switch
**Decision:** The settings view has a text box for the template and a switch to pause the extension. Nothing else.
**Why:** Keep it minimal. A live preview, placeholder list and character count aren't needed: the template is already under 300 characters, and I see the filled note anyway.

### One template for now; several later, with a default
**Decision:** V1 has one template. Later: several templates, where the last one chosen stays the default.

### Placeholders `{name}` and `{company}`; nothing else changes
**Decision:** Only `{name}` and `{company}` are replaced. Every other character of the template stays exactly as written.

### First name only, cleaned up
**Decision:** Use the first name only. Remove titles (Dr., Mr., Ms., …), credentials (PhD, MBA, …), and nicknames in parentheses: "Robert (Bob) Smith" → Robert.
**Considered:** Using the nickname (Bob). Decided on the legal first name.

### Company names without legal suffixes
**Decision:** Remove Inc, LLC, Ltd, Corp and similar from company names.
**Why:** That's how people write company names in a message.

### Fill even when the company is uncertain
**Decision:** If the company came from a backup source (Experience or headline), fill anyway and mention it in the green message.
**Why:** I review every note before sending, so fixing a word is easy.

### Account is Premium; 300-character limit
**Decision:** Plan for LinkedIn Premium: 300-character notes, no monthly cap on personalized notes to worry about. The template is already under 300.

### Human-like pacing for V2 clicks
**Decision:** In V2, wait a random amount of time between clicks, about as long as a person takes to move from one button to the next (proposed: 0.7–1.6 s), and wait for each element to appear.
**Why:** Avoid looking like a script clicking instantly.

### V2 stop cases
**Decision:** In V2, don't continue if the invite is pending, we're already connected, LinkedIn asks for an email, or there's no Connect option. Show why in red.

### English LinkedIn interface only; name stays "Reachout Tool"
**Decision:** Find buttons by their English text. Working name "Reachout Tool" kept.

### Update to how the work is split
**Decision:** There are now two chats. The docs chat (this folder's session) keeps README, spec and journal and writes no code. A separate build chat writes the code when told what to build.
**Why:** Replaces the earlier plan of me writing all the code myself.

### Popup look: Chrome's own popup, light and minimal (Q-A)
**Decision:** Use Chrome's built-in extension popup with a light, minimal style. Not see-through.
**Why:** As far as we know, Chrome draws its popup on a solid background, so true translucency would mean drawing a panel on LinkedIn's page, which adds something LinkedIn could notice.
**Considered:** A translucent panel on the LinkedIn page. Dropped.

### Popup closes itself after a green "Filled" (Q-B)
**Decision:** After a green result, the popup closes on its own after about 1.5 seconds. On red it stays open until clicked away.
**Why:** I move through tabs quickly; I shouldn't have to dismiss it each time.

### Template is pasted into settings, not built in (Q-D)
**Decision:** On first install the template box is empty, with a hint ("Paste your template, using {name} and {company}"). I paste my message in once; it's stored only in Chrome's settings.
**Why:** Keeps my personal message out of the project files and git, in case the repo is ever public.
**Considered:** Writing the message into the code as the starting template. Saves one paste, but puts the message in the repo.

### Real LinkedIn page samples, kept out of git
**Decision:** Before building, I saved one real profile page by hand (full page HTML, element paths for the name and note box, screenshots) into `test-pages/`. Added a `.gitignore` that excludes `test-pages/` (plus `.DS_Store`, editor folders, packed extension files).
**Why:** Gives the build real page structure instead of guesses. The samples contain other people's profiles, so they never go into git.
**Findings** (written up in PROJECT_SPEC.md §13): the Connect dialog is inside a shadow root (`#interop-outlet`); the note box is `textarea#custom-message`; the name is an `<h2>` in the top card; the top-card company has no "Current company" label any more, so company source #1 in the spec was reworded to the company line on the right of the top card.

### More → Connect sample deferred to V2
**Decision:** No sample of a profile with Connect under More. On the 2–3 profiles tried, Connect was always the first button.
**Why:** V1 doesn't click Connect, so it isn't needed yet. Capture one before building V2.

---

## 2026-12-02: building V1 (decisions from the build chat)

### Pause switch saves instantly (M1)
**Decision:** Flipping the pause switch in settings saves right away. The Save button is only for the template.
**Why:** That's how on/off switches normally behave.
**Considered:** Saving the switch together with the template when Save is clicked.

### Settings view has a ← Back button (M1)
**Decision:** The settings view shows a "← Back" button at the top that returns to the status view. The gear button only opens settings.
**Why:** A Back button is easier to find than a gear that also takes you back.
**Considered:** The gear button toggling between the two views; Save also returning to the status view.

### Name: the heading wins, the Connect label is the backup (M2)
**Decision:** The first name comes from the top card's name heading. The Connect link's label ("Invite Jane Doe to connect") is the cross-check: if the two disagree, the heading is used and a warning goes to the console. If the heading gives nothing, the label is used instead.
**Considered:** Showing red and not filling when they disagree; using the heading only, with the label just logged.

### Company from the headline stops at the first separator (M2)
**Decision:** When the company comes from the headline, take the text after " at " or "@" and stop at the first separator (| • · , – — " - " or "("). "Recruiter at Acme | Hiring engineers" → Acme. The green message still says "company from headline, please check".
**Considered:** Taking everything after "at".

---

## 2026-12-03

### Company names: drop brackets and "+ N more" (M2)
**Decision:** Anything in brackets is removed from the company name ("Acme Research (ARC)" → "Acme Research"). When the top-card company line shows several current jobs ("Acme + 2 more"), only the first company is kept.
**Why:** Found while testing M2 on real profiles: the abbreviation and the "+ 2 more" don't belong in a message.

### No template saved: red, pointing to settings (M3)
**Decision:** If no template is saved when the icon is clicked, show red "Not filled: add your template in settings first" and don't read or fill anything.
**Considered:** Also switching the popup straight to the settings view.

### Text already in the note box gets replaced (M3)
**Decision:** If the note box already has text, the filled template replaces it. Clicking the icon again simply refills; edits made in the box are lost.
**Considered:** Showing red and leaving the box alone, so it has to be cleared by hand before refilling.

### The build chat writes the README setup section (M4)
**Decision:** The setup steps in README.md were written by the build chat.
**Considered:** Handing the text to the docs chat to add.

### V1 built (M0–M4)
**Status:** All V1 milestones are built and committed (M0–M1 on 2026-12-02, M2–M4 on 2026-12-03). M4's "use it for real for a few days" check is in progress. PROJECT_SPEC.md now matches what was built (red messages, name and company rules, replacing existing note text, Experience lookups) and marks the milestones done.
**Next:** real-use check, then V2 (first capture a profile with Connect under More).

### Experience company without a logo: cut at " · " (M4 real use)
**Decision:** When the company comes from the first Experience entry's second line (the entry has no logo), cut it at the first " · ": "Acme · Full-time" → "Acme".
**Why:** That line can carry the job type after the company name.

### Profile 2 captured: Connect under More (for V2)
**What:** Saved a 3rd-degree profile whose buttons are Message · Follow · More, with Connect inside the More menu (page HTML, a screenshot with the menu open, JS paths for the More button and the menu's Connect item). Findings are in PROJECT_SPEC.md §13.
**Learned:** LinkedIn's class names changed completely in one day, which confirms the rule never to use them. The More menu only exists after it's opened and sits outside the top card under a generated id. On these profiles the top card has no Connect link at all, so for V2 "no Connect link in the top card" means look under More.
**Still to capture before V2:** the open menu's HTML, the Add a note button, the note box after More → Connect, and the stop cases.

---

## 2026-12-05

### V1 done
**Status:** Used V1 for real over a few days and it worked well, so M4's check is passed and V1 is closed. Next is V2.

### M5 and M6 built together
**Decision:** Build V2's two milestones (opening the dialog, and the stop cases) in one go, so the whole flow can be tested at once.
**Why:** They're small and closely linked, and testing them together is quicker.

### Stop cases built without samples: only click what's clearly recognized
**Decision:** No page samples for pending, already connected, Follow-only or email required. Instead V2 only ever clicks something it positively recognizes: this person's Connect (top card, or under More), then Add a note. If it can't find one, or something it doesn't expect shows up after a click, it stops, clicks nothing more, and shows red with what it was looking for.
**Why:** Those profiles are hard to find on purpose. They all show up as "no Connect found" or "Add a note didn't appear", so the safe rule covers them without knowing exactly what each looks like.
**Considered:** Capturing a sample of each case first. Can be done later if a red message turns out to be confusing.

### "Also connect?" switch in settings (first called "Open Connect for me")
**Decision:** Settings get a switch called **Also connect?**, on by default. On: clicking the icon opens Connect (or More → Connect) → Add a note, then fills (V2). Off: clicking the icon only fills an already open note box (V1). Either way, if the note box is already open, it just fills. Built together with M5 and M6.
**Why:** If the automatic clicking stops working, or LinkedIn seems to react to it, I can drop back to fill-only without touching the code.
**Considered:** No switch, V2 only.

### V2 details the spec didn't cover (build chat, M5 + M6)
Decided while building, to keep to the "only click what's clearly recognized" rule:
- **The 300-character check runs before any click.** If the filled note would be too long, it's red and nothing is clicked, instead of opening the dialog and then failing.
- **If the "Add a note?" dialog is already open**, Connect has already been clicked, so it goes straight to clicking Add a note instead of clicking Connect again.
- **The note box doesn't appear after Add a note** → red "the note box didn't appear after Add a note", a third stop message next to the two in the spec.
- **A second click on the icon while the first is still clicking through** is refused with red "still working on the last click", so nothing gets clicked twice.
- **Each wait gives up after 5 seconds.**
- **Only visible elements are clicked** (the page holds hidden copies of some buttons).
- **The More menu's Connect is recognized** as: added to the page after More was clicked, visible text exactly "Connect", outside the top card and outside the "More profiles for you" sidebar. It's clicked only if exactly one such item exists. Its attributes are logged, to capture what the spec still lists as unknown.
- **Clicks send the full sequence of pointer and mouse events** a real click produces, at a slightly random point near the middle of the button. Anything whose text or label mentions "Send" is refused outright.
**Why:** Each keeps a wrong or doubled click from happening, or stops before the page is left half-done.

### V2 tested
**Status:** Tested on real profiles: the "Also connect?" switch, Connect visible, Connect under More (two profiles), no Connect (an existing connection), a pending invite, closing the popup mid-way, and a second click while running. All worked. The pacing feels slower than clicking by hand, which is fine. README updated for V2 (Use it, Settings, Red messages).
**Noted for later:** On a pending invite it stops correctly, but the red message can't say which case it is ("invite pending, already connected, or Follow-only"), and it takes about 5 seconds because it opens More and waits for a Connect item that never comes. Recognizing the "Pending" button could give a clearer message. Not decided; no change for now.

### V2 done
**Status:** V2 (M5, M6 and the "Also connect?" switch) is built, tested and in use. PROJECT_SPEC.md now marks it done and includes the build chat's extra stop messages, the 300-character check before any click, and the 5-second wait. The leftover page captures in spec §13 are now optional.

### Several templates: undecided, for later review
**Decision:** Not building several templates for now. It stays in the spec under "Later", marked as not decided.

### M7: recognize the Pending button
**Decision:** Fix the slow, vague stop on pending invites. If the top card shows a visible Pending button, stop at once with red "invite already pending", without opening More or clicking anything. The Pending button itself is never clicked: on LinkedIn, clicking it offers to withdraw the invite.
**Why:** Today it takes about 5 seconds (it opens More and waits for a Connect that never comes), and the message can't say which case it is.

### Email asked: left as it is
**Decision:** No special handling when LinkedIn asks for the person's email. Seen live: the email dialog still offers Add a note, so the note gets filled, but LinkedIn won't send until the email is entered. It fails safely. Removed from the spec's stop cases.
**Why:** Extra handling would add rules and code for no real benefit.

### When LinkedIn changes its page
**Decision:** No advance work. When something starts failing, I capture the page the usual way and we fix `selectors.js` then.

### Docs cleanup
**Decision:** Removed the keyboard shortcut and daily counter from all docs. Neither is planned.

### M7 details the spec didn't cover (build chat)
**Decision:** The Pending check runs after the name, company and 300-character checks (spec step 4) and before the popup shows "⏳ Opening Connect…", so a pending profile goes straight to red without that message flashing up. The Pending element is logged (tag, text, aria-label, href) to capture what it really is. The refuse-to-click rule now refuses anything whose text or label mentions "Send" or "Pending".
**Why:** "Opening Connect…" would be misleading when nothing is going to be clicked.

### M7 tested
**Status:** Tested on real profiles: a pending invite (red "invite already pending" at once, nothing clicked), a normal Connect profile and a Connect-under-More profile (both work as before), and an existing connection. README's red-messages table now includes "invite already pending".

---

## 2026-12-09

### LinkedIn change broke Connect and Add a note
**What happened:** The extension stopped working: on profiles with a visible Connect it said "no Connect option", and on Connect-under-More profiles it clicked Connect but then didn't find Add a note. Captured both console logs and screenshots of the More menu and both dialogs in `test-pages/2026-12-09/`.
**Found:**
1. The Connect link's `href` is now the person's profile URL instead of `/preload/custom-invite/…`. The extension required the old `href`, so it never found the top-card Connect. The `aria-label` ("Invite … to connect") is unchanged.
2. The Connect dialogs look slightly different (a "Premium" bar, the counter inside the note box), and after Connect the extension couldn't find Add a note. Most likely the dialog moved out of `#interop-outlet`'s shadow root. Not confirmed.
**Decision:** Fix (1) by finding Connect by its `aria-label` only, scoped to the top card. For (2), widen the dialog search (the old shadow root, other shadow roots, same-origin frames, page dialogs) and log where the dialog is found, so the next test shows exactly where it lives. Details in PROJECT_SPEC.md §13, "Changes seen 2026-12-09".

### Fix details the request didn't cover (build chat)
- **Connect is matched by its label on any element**, not only `<a>`, still only inside the top card and only visible copies. If LinkedIn turns the link into a button, it keeps working.
- **"Page dialogs" also include `[aria-modal="true"]`**, alongside `[role="dialog"]`, `[role="alertdialog"]` and `<dialog>`, because restyled dialogs often mark themselves that way.
- **The note box must now be visible** (before, a hidden copy would have counted), in line with "first visible match".
- **When a wait for the dialog times out, extra diagnostics go to the console:** a summary of every place holding a dialog, an "Add a note" button or a textarea, and where the text "Add a note" (and the dialog titles) appears anywhere, including outside the four places. This is logging only; nothing found that way is ever clicked.
**Why:** The cause of (2) isn't confirmed, so one failed test should be enough to show where the dialog really is.
**Seen in the 2026-12-09 screenshots:** the "Add a note to your invitation?" dialog is open on the Connect-under-More profile. If that came from the extension's click, the click works and only the lookup misses the dialog. The new "page address" and "dialog probe" lines will confirm it.

### Add a note: found where it moved (docs chat)
**What:** Captured the JS path and outerHTML of the "Add a note" button (`test-pages/2026-12-09/notes.txt`). The first Connect dialog is now a native `<dialog>` in the page under `#root`, not in `#interop-outlet`'s shadow root, and **Add a note is an `<a>` link, not a `<button>`**. That's why the lookup failed: it only looked at buttons. The note box wasn't captured.
**Decision:** The widened search already covers page `<dialog>`s (place 4). The fix is to also accept a link (`a`) with the exact text "Add a note". Recorded in PROJECT_SPEC.md §13.

### Add a note as a link: safety check before clicking (build chat)
**Decision:** Add a note is now found as a link or button (`a, button, [role="button"]`) with text or aria-label exactly "Add a note", still only in the dialog places. Before clicking, its `href` is logged. If the `href` would leave the page (anything other than none, empty, `#…`, or the current profile's own address), it isn't clicked and the popup shows red "Add a note links to another page, so it wasn't clicked (see the tab's console)", a new stop message. The dialog probe also lists editable (`contenteditable`) elements inside dialogs, to show whether the note box is no longer a textarea.
**Why:** A link can navigate away, which would leave the page half-done; the stop rule says to click only what's clearly safe.

### Note box is now a rich-text editor (docs chat)
**What:** With the Connect and Add a note fixes in, the extension opened the note box but showed "the note box didn't appear after Add a note". The NOTE BOX capture in `test-pages/2026-12-09/notes.txt` shows why: the note box is no longer a `<textarea>` but a `<div contenteditable="true" role="textbox" aria-placeholder="Ex: We know each other from...">` (a Tiptap/ProseMirror editor) in the same page `<dialog>`. The lookup only accepted textareas, and the fill code only knows how to fill a textarea.
**Decision:** Recognize the editor by `contenteditable`, `role="textbox"` and the placeholder (or by sitting in the "Add a note to your invitation" dialog), searching the open `<dialog>` first. Fill it by selecting its contents and inserting text the way typing or pasting would, then check its text. Keep the textarea path as a fallback. Recorded in PROJECT_SPEC.md §13 and §7.4.

### Filling the editor: details (build chat)
- **Order of attempts:** (1) the editor's "insert text" command on its selected contents; (2) if the text doesn't match, one paste event carrying the note as plain text; (3) if the text matches but the template's line breaks were lost, type the note line by line, with a paragraph break (what Enter does) between lines, so blank lines stay blank. Never sets `innerHTML` or `textContent`.
- **How "matches" is checked:** the editor's text is read paragraph by paragraph (a `<br>` inside a paragraph counts as a line break; one at the very end of a paragraph doesn't, since it's only there to give an empty line its height). Text matches when it equals the note ignoring whitespace and non-breaking spaces; line breaks are kept when every line matches.
- **The textarea fallback stays strict:** a textarea counts only if it's `#custom-message`, has the "Ex: We know each other" placeholder, or sits in the "Add a note to your invitation" dialog. Never just any textarea (a same-origin iframe on the page holds an unrelated one).
- **After filling, the log shows** LinkedIn's counter (e.g. "251/300") and whether Send is enabled. Both are only read, never clicked.
- **Class names** (tiptap/ProseMirror) appear only in the log as a hint, never in a lookup.
**Why:** The editor ignores or undoes direct changes to its contents, so text has to go in the way a person's typing or pasting would, and the result has to be checked rather than assumed.

### 2026-12-09 fixes tested
**Status:** After the Connect label, "Add a note" link and rich-text note box fixes, the extension works again on real profiles. Connect visible, Connect under More, the note box opened by hand ("Also connect?" off) and a pending profile all behave as before the LinkedIn change.

---

## 2026-12-16

### Company not found until Experience is scrolled into view (open)
**What:** On some profiles the popup says "couldn't find the company" until I scroll down and click again. LinkedIn only loads the Experience section when it's scrolled into view, so when the profile header has no company line and the headline has no "at"/"@", none of the three sources is on the page yet.
**Proposed fix:** when the header's company line is missing, have the extension bring Experience into view (or wait for it to load), read it, then put the page back where it was. Not decided yet; see PROJECT_SPEC.md Open questions.

### V3 idea: save job listings to my Google Sheet (open)
**What:** A new feature, written up with the build chat: on a job page (Workday and others), clicking the icon reads the role and company and shows them in the popup to edit. Save writes company, role and a "link" (linked to the job URL) to the next empty row of my sheet, and warns if that URL is already there. One-time setup: connect Google, paste the sheet URL, choose the tab and the three columns.
**Status:** Proposed, not started. Two things are still open: how to connect to the sheet (Google sign-in or an Apps Script link), and my list of job sites. Written up as V3 in PROJECT_SPEC.md §14, with the open questions at the end of the spec.

### Experience loading: leave as it is (Q-EXP)
**Decision:** No change. When the company can't be found, I scroll down and click again.
**Why:** The current approach works well enough.
**Considered:** Having the extension scroll Experience into view, read it, and scroll back.

### V3: one click, two modes, decided by the page (Q-V3c)
**Decision:** Clicking the icon on a LinkedIn profile does the connection steps, as today. On any other page, LinkedIn job listings included, it looks for the job: if it finds nothing, it says not found; otherwise it shows company, role and link in the popup to edit, and **Save** sends them to the sheet. No extra button to choose the mode.

### V3: no duplicate check (Q-V3d)
**Decision:** The extension doesn't check whether the job is already in the sheet. Every Save adds a row.
**Why:** The sheet already flags duplicates itself.

### V3: only company, role and link (Q-V3e)
**Decision:** The extension writes three things: company, role, and the job link. Nothing else.

### V3: Apps Script link, stored only in the extension (Q-V3a)
**Decision:** Connect to the sheet with an Apps Script web link instead of Google sign-in. The link is pasted into the extension's settings and stored only on this computer (Chrome's local storage, not synced, never in the project files or git).
**Why:** Much less setup than a Google Cloud project. If the link ever leaks, a new one can be made and the old one switched off.
**Considered:** Google sign-in: safer (only I can write) but about 15 minutes of Cloud setup, plus re-signing in while the project is in testing mode.

### V3: job sites (Q-V3b, pending)
**Status:** I'll share the list of job sites, with a page capture for each, so each gets a site rule where needed.

### V3: nothing found means just "couldn't find the job" (Q-V3f)
**Decision:** If the extension can't read the job from the page, the popup only says it couldn't find it. No empty fields to fill in; I add that job to the sheet by hand.
**Considered:** Showing the fields with the link already filled in, so company and role could be typed in the popup.

### V3: anyone using the extension picks their own columns
**Decision:** The settings let whoever installs the extension choose which column gets the company, which gets the role and which gets the link, along with their own Apps Script link. The link column always shows the word "link", linked to the job's address.
**Why:** The extension should work with anyone's sheet, not just mine.

### V3: secret word for the Apps Script link (Q-V3g)
**Decision:** Add a secret word. It's set in two places, the script's settings in the sheet and the extension's settings, and sent with every save. The script refuses to write if it doesn't match.
**Why:** Then a leaked link alone can't add rows to the sheet.

### The real link and secret word are never written down
**Decision:** The actual Apps Script link and secret word only ever go into the extension's settings and the script's settings. Never into the docs, code, commits, console logs or chats. The docs only describe that they exist.
**Why:** The project is on GitHub; anything written in it should be treated as public.

### V3 job sites: LinkedIn, Greenhouse, Ashby, Workday (Q-V3b)
**Decision:** V3 covers LinkedIn job listings, Greenhouse, Ashby and Workday. Rippling is rare, so it's left out for now.
**Checked (docs chat, one public job page each, opened in a browser):** Ashby and Workday include the hidden job details (`JobPosting`) with the role and company, so they need little or no site rule. Workday's need entity decoding (`&amp;` instead of `&`) and suffix cleanup ("Vertex, Inc."). Greenhouse has none, but its `<h1>` is the role and its page title reads "Job Application for Role at Company", so a small rule covers it. LinkedIn job pages need sign-in, so they need a capture from me. Details in PROJECT_SPEC.md §14.2.

### LinkedIn job pages checked (Q-V3b done)
**What:** Captured a LinkedIn job (page HTML, a screenshot, and the role and company elements) in `test-pages/jobs/`. No hidden job details: the "JobPosting" search hit was only LinkedIn's internal id inside a link. But the tab title reads "Role | Company | LinkedIn", and the company link carries `aria-label="Company, Acme."`, so a small site rule covers it, with the role's `<p>` and the logo label as backups.
**Decision (proposed):** Save LinkedIn job links cleaned to `linkedin.com/jobs/view/<id>/`, without tracking parts. Details in PROJECT_SPEC.md §14.2.

### V3 M8 scope: read company and role; link not shown
**Decision:** M8 is only about reading: on a non-profile page, the popup shows the company and role it read (editable), or says it couldn't find the job. The link isn't shown in the popup; it's worked out from the address and saved with them in M9. The site rules (first planned as M10) are part of M8, since all four sites are checked. Choosing the sheet's columns comes in M9, with saving.

### Pause applies to LinkedIn profiles only (M8)
**Decision:** The pause switch only stops the profile steps (filling and connecting). Job pages are still read while paused. The switch's tooltip says so.
**Considered:** Pausing both modes (the spec's proposal).

### M8 details the spec didn't cover (build chat)
- **Which mode:** decided by the tab's address. `linkedin.com` with a path starting `/in/` is a profile; everything else is job mode.
- **Shared cleanup:** the company cleanup (legal suffixes, brackets) moved unchanged from `fill.js` into a new `clean.js`, used by both modes. The profile flow behaves exactly as before. New files: `clean.js`, `job-selectors.js` (the job site rules) and `job.js` (job mode).
- **Waiting for the hidden job details:** up to 5 seconds (like the LinkedIn waits), checked every quarter second, but only on pages without a site rule. Greenhouse and LinkedIn jobs don't have them, so they go straight to their rule. A page that isn't a job therefore takes about 5 seconds to say "couldn't find the job".
- **Field by field:** the hidden details go first; the site rule fills in whichever of company and role is still missing.
- **Greenhouse:** the rule applies on `job-boards.greenhouse.io` only, and the page title must start with "Job Application for" before the text after " at " is used.
- **LinkedIn jobs:** the company link is preferred when its `componentkey` ends in this job's id (the search page lists other jobs). An unread-count prefix like "(3) " is removed from the tab title. The title's company is compared with the company found after cleanup, ignoring case. If the address has no job id, the link is the page address as it is.
- **Job mode popup:** stays open (no auto-close), so the fields can be edited.
**Why:** Keep the profile side untouched, and only use what clearly belongs to this job.

### M8 tested
**Status:** All test cases passed on real pages: an Ashby job, a Workday job, a Greenhouse job, a LinkedIn job (single job page and the search page with the job on the right), a page that isn't a job ("couldn't find the job on this page"), and a LinkedIn profile (connection steps work exactly as before). There's no Save button yet, as planned: saving to the sheet is M9, to be picked up later.

## 2026-12-17

### M9: sheet layout and Save behavior (Q-M9a to Q-M9f)
**Decision:**
- **Columns:** company → B, role → C, link → E (the word "link", linked to the job). These are the defaults in settings; anyone else can change them.
- **Which row:** each save goes in the row right after the last filled one. Found from the company and role columns only, since G and H hold the sheet's own duplicate flags (TRUE/FALSE formulas) and E may already have "link" written further down.
- **Duplicates:** the extension doesn't check or show them. Showing "already in the sheet" in the popup is a later V3 idea.
- **Partial saves:** allowed. If the company wasn't found, I type it into the box from the page; Save sends whatever is in the two fields.
- **After a green "Saved":** the popup closes itself, as on LinkedIn.
- **No "Check connection" button** for now; kept as a later idea.
**Still open:** the tab name, and how the existing links in E are made (Q-M9g, Q-M9h in the spec).

### M9: tab name and link style (Q-M9g, Q-M9h)
**Decision:** The tab name is typed into settings (no default, and not written into the code). Column E's links are the word "link" with the address attached (like Insert link), not a HYPERLINK formula, and empty rows below already have "link" typed in. New rows match that.

### Keep the sheet private
**Decision:** The sheet stays shared as Restricted. Sharing it as "anyone with the link" was considered: it wouldn't let the extension write without a Google sign-in anyway, and it would expose the whole sheet with an address that can't be changed. The Apps Script can only add a row, and only with the secret word.

### M9 details the spec didn't cover (build chat)
- **The script** is `apps-script/Code.gs`. The secret word's Script Property is named `REACHOUT_SECRET_WORD`. The script checks the word before anything else, compares it without stopping at the first difference, and never logs the request.
- **Two extra error codes** besides wrong secret / tab not found / bad input / other: `secret-not-set` (the Script Property is missing, so setup can be told apart from a wrong word) and `busy` (another save held the lock for over 10 seconds).
- **Input checks in the script:** columns are letters A–ZZZ, all three different, and inside the tab's columns; company and role are at most 500 characters each and at least one is filled; the link must be http(s) and at most 2,000 characters. If the tab is full, a row is added at the bottom.
- **Plain text:** company and role are written as rich-text values, which are always literal, so `=`, `+`, `-` or `@` at the start stays text. An empty field leaves its cell blank.
- **Settings:** the sheet settings have their own **Save** button in a "Google Sheet (job pages)" section, separate from the template's. Column letters are upper-cased and must be different. The link check is light: a link that doesn't look like `https://script.google.com/macros/s/…/exec` is still saved, with a warning.
- **Saving:** company and role are trimmed before sending. The request is a plain-text POST with the details in the body (never in the address), no cookies, and a 20-second time limit, since Apps Script can be slow to start. An answer that isn't the script's JSON (e.g. a Google sign-in page when access isn't "Anyone") gets its own red message.
- **README:** the main red-messages table had been removed, so the save messages are in a table inside the new "Saving jobs to a Google Sheet" section.
**Why:** Keep the script write-only and hard to misuse, and make each setup mistake show a message that says what to fix.

### M9 tested
**Status:** Set up from the README and tested: normal save (right row, "link" opens the job), company typed by hand, both fields empty (blocked), wrong secret word (refused, nothing written), wrong tab name, missing settings, no internet, a value starting with "=" (stays text), and a LinkedIn profile (unchanged). All pass.
**Learned:** The first save said "the sheet's script has no secret word set" because the wrong link had been pasted into settings: it pointed to a script without the Script Property. The README's red-messages table now says to check the link first for that message.

### README: no red-messages table for saving
**Decision:** Removed the "Red messages when saving" table from the README.
**Why:** It made the README long, and the red messages in the popup already say what's wrong.

### Workday: wrong or missing company (found in use)
**What:** On two Workday job pages the role was right but the company wasn't: one showed no company, the other showed a legal-entity name instead of the brand. Checked both pages (public, no sign-in): Workday's hidden job details had an empty company on one and the legal entity on the other. Nothing else on the page names the company; the address does (`<company>.wd5.myworkdayjobs.com`).
**Decision (proposed):** On Workday, use the hidden company name only when it matches the company name in the address; otherwise use the address name, and say "company from the web address, please check" in the popup. Details in PROJECT_SPEC.md §14.2.

### Workday company: details the spec didn't cover (build chat)
- **Only on a job page:** the address check runs only when Workday's hidden job details were found. If none appear within the 5-second wait, the popup still says "couldn't find the job on this page" rather than showing just the company from the address (e.g. on a Workday search page).
- **Address name:** the part before `.wdN.myworkdayjobs.com`. If the address doesn't have that shape, the hidden company name is kept as it is, with no note.
- **Comparing:** letters and digits only, lowercased, after the usual cleanup ("Vertex" vs "vertexinc" match). Only the first letter of the address name is capitalized; the rest is left as it is ("acme-corp" → "Acme-corp").
- **The note** stays under the Company box while the popup is open, even if the company is edited.
**Why:** Keep the address from turning a non-job page into a job, and keep the rule small.

### Workday company fix tested
**Status:** Works: the Cisco and Litera pages now show the right company (from the address, with the "please check" note), and Vertex still shows its own name. The proposed rule above is now the decision.
