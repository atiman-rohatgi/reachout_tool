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
