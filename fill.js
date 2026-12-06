// Runs in the LinkedIn tab when you click the extension icon. popup.js injects
// selectors.js and this file, then calls globalThis.ReachoutRun({ template, alsoConnect }).
// The object it resolves to is what popup.js receives.
//
// Steps (PROJECT_SPEC.md §8):
//   1. no template → red
//   2. note box already open → read name + company → fill (V1), whatever the switch says
//   3. "Also connect?" off → red "open Connect → Add a note first"
//   4. read name + company BEFORE any click; missing → red, nothing clicked
//   5. invite already pending → red at once, nothing clicked (M7); otherwise click
//      this person's Connect (top card, or More → Connect), then Add a note
//   6. fill the note
// It only clicks what it positively recognizes (Connect, More, the menu's Connect,
// Add a note), never Send. If the next thing doesn't appear, it stops and leaves the
// page as it is. Every step is logged to the tab's console with the prefix [Reachout].

(() => {
  const S = globalThis.ReachoutSelectors;
  const NOTE_LIMIT = 300; // LinkedIn Premium's note limit
  const WAIT_TIMEOUT_MS = 5000; // how long each step waits for the next thing to appear
  const PAUSE_MIN_MS = 700; // human-like pause before each click: 0.7–1.6 s
  const PAUSE_MAX_MS = 1600;

  let startedAt = performance.now();
  const since = () => `+${((performance.now() - startedAt) / 1000).toFixed(2)}s`;
  const log = (...args) => console.log('[Reachout]', since(), ...args);
  const warn = (...args) => console.warn('[Reachout]', since(), ...args);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // ---------- name cleanup ----------

  const TITLES = new Set(['dr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'prof', 'professor']);

  // Matched case-sensitively after removing dots ("Ph.D." → "PhD"), so a name like
  // "Ma" isn't mistaken for the degree "MA".
  const CREDENTIALS = new Set([
    'PhD', 'MBA', 'MD', 'JD', 'DDS', 'CPA', 'CFA', 'PMP', 'PE', 'RN', 'MS', 'MSc', 'MA', 'MEng',
    'BS', 'BSc', 'BA', 'BEng', 'PHR', 'SPHR', 'SHRM-CP', 'SHRM-SCP', 'CSM', 'Jr', 'Sr', 'II', 'III',
  ]);

  const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;
  const PRONOUNS = /\b(she|he|they|xe|ze)\s*\/\s*[a-z]+(\s*\/\s*[a-z]+)?\b/gi;

  // "Dr. Robert (Bob) Smith, PhD 🚀" → "Robert"
  function firstName(fullName) {
    let s = fullName
      .replace(EMOJI, ' ')
      .replace(/[([][^)\]]*[)\]]/g, ' ') // nicknames and pronouns in brackets
      .replace(PRONOUNS, ' ')
      .split(',')[0]; // "Jane Doe, PhD" → "Jane Doe"

    let words = s.split(/\s+/).filter(Boolean);
    while (words.length && TITLES.has(words[0].toLowerCase().replace(/\.$/, ''))) {
      words.shift();
    }
    words = words.filter((w) => !CREDENTIALS.has(w.replace(/\./g, '')));

    const first = (words[0] ?? '')
      .replace(/^[^\p{L}\p{M}]+/u, '') // stray leading symbols
      .replace(/[^\p{L}\p{M}.]+$/u, ''); // stray trailing symbols (keeps "J.")
    return first;
  }

  // ---------- company cleanup ----------

  // Legal suffixes removed from the end of a company name (compared without dots,
  // ignoring case): "Acme, Inc." → "Acme", "Acme Pvt. Ltd." → "Acme".
  const SUFFIXES = new Set([
    'inc', 'incorporated', 'llc', 'llp', 'lp', 'ltd', 'limited', 'corp', 'corporation', 'co',
    'gmbh', 'ag', 'plc', 'sa', 'se', 'nv', 'bv', 'ab', 'oy', 'srl', 'spa', 'pty', 'pvt', 'pte', 'kk',
  ]);

  function cleanCompany(raw) {
    // Drop anything in brackets: "Acme Research (ARC)" → "Acme Research".
    let s = raw.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+/g, ' ').trim() || raw.trim();
    for (;;) {
      const match = s.match(/^(.*?)[\s,]+([\p{L}.]+)$/u); // split off the last word
      if (!match || !SUFFIXES.has(match[2].replace(/\./g, '').toLowerCase())) break;
      const rest = match[1].replace(/[\s,&]+$/, '');
      if (!rest) break;
      s = rest;
    }
    return s;
  }

  // "Engineering Manager at Acme | Hiring" → "Acme"
  // Takes the text after the first " at " or "@", cut at the first separator.
  function companyFromHeadline(headline) {
    const match = headline.match(/(?:\s+at\s+|\s*@\s*)(.+)$/i);
    if (!match) return '';
    return match[1].split(/\s*(?:[|•·,–—(]|\s-\s)/)[0].trim();
  }

  // ---------- reading ----------

  function readName(topCard) {
    const heading = S.nameHeading(topCard);
    const headingName = heading ? S.text(heading) : '';
    log('Name: looked for the <h2> in the top card →', headingName ? `"${headingName}"` : 'not found');

    const link = S.connectLink(topCard);
    const labelName = link ? S.connectLabelName(link) : null;
    log('Name: looked for the Connect link label "Invite … to connect" →',
      labelName ? `"${labelName}"` : 'not found');

    const fromHeading = headingName ? firstName(headingName) : '';
    const fromLabel = labelName ? firstName(labelName) : '';
    log('Name: first name from heading →', fromHeading ? `"${fromHeading}"` : 'none',
      '| from Connect label →', fromLabel ? `"${fromLabel}"` : 'none');

    if (fromHeading && fromLabel && fromHeading !== fromLabel) {
      warn(`Name: heading and Connect label disagree ("${fromHeading}" vs "${fromLabel}"). Using the heading.`);
    }
    if (fromHeading) return { first: fromHeading, heading };
    if (fromLabel) {
      log('Name: using the Connect label because the heading gave nothing.');
      return { first: fromLabel, heading };
    }
    return null;
  }

  function readCompany(topCard, heading) {
    // 1. Company line on the right of the top card.
    const line = S.topCardCompanyLine(topCard);
    const lineName = line ? S.companyLineName(line) : '';
    log('Company 1/3: looked for the top-card line with the company-accent icon →',
      lineName ? `"${lineName}"${S.isVisible(line) ? '' : ' (hidden copy)'}` : 'not found');
    if (lineName) return { raw: lineName, source: 'top card' };

    // 2. Top entry in Experience.
    const section = S.experienceSection();
    log('Company 2/3: looked for the Experience section →', section ? 'found' : 'not found (may not be loaded yet)');
    if (section) {
      const entry = S.firstExperienceEntry(section);
      if (entry) {
        const fromLogo = S.entryLogoCompany(entry);
        const lines = S.entryLines(entry);
        log('Company 2/3: first Experience entry lines →', lines, '| logo label →', fromLogo || 'none');
        // Without a logo, the company is the second line, which can carry the job
        // type after a dot: "Acme · Full-time" → "Acme".
        const name = fromLogo || (lines[1] ?? '').split(' · ')[0].trim();
        if (name) return { raw: name, source: 'Experience' };
      } else {
        log('Company 2/3: no entries in the Experience section.');
      }
    }

    // 3. Headline, text after " at " or "@".
    const headlineEl = heading ? S.headline(topCard, heading) : null;
    const headline = headlineEl ? S.text(headlineEl) : '';
    const fromHeadline = headline ? companyFromHeadline(headline) : '';
    log('Company 3/3: headline →', headline ? `"${headline}"` : 'not found',
      '| company from it →', fromHeadline ? `"${fromHeadline}"` : 'none');
    if (fromHeadline) return { raw: fromHeadline, source: 'headline' };

    return null;
  }

  // Reads first name and company from the top card. Returns { ok: true, found }
  // or { ok: false, reason }.
  function readProfile() {
    const topCard = S.topCard();
    log(`Top card: looked for ${S.TOP_CARD} →`, topCard ? 'found' : 'not found');
    if (!topCard) return { ok: false, reason: 'no-name' };

    const name = readName(topCard);
    if (!name) {
      log('Result: no name found.');
      return { ok: false, reason: 'no-name' };
    }

    const company = readCompany(topCard, name.heading);
    if (!company) {
      log('Result: no company found.');
      return { ok: false, reason: 'no-company' };
    }

    const cleaned = cleanCompany(company.raw);
    if (cleaned !== company.raw) log(`Company: cleaned up "${company.raw}" → "${cleaned}"`);

    log(`Read: "${name.first}" · "${cleaned}" (company from ${company.source})`);
    return {
      ok: true,
      topCard,
      found: { firstName: name.first, company: cleaned, companySource: company.source },
    };
  }

  // ---------- filling ----------

  // Only {name} and {company} change; every other character stays as written.
  // (Function replacers, so "$" in a name or company is inserted literally.)
  function fillTemplate(template, first, company) {
    return template.replaceAll('{name}', () => first).replaceAll('{company}', () => company);
  }

  // Put the text in the way pasting would, so LinkedIn registers it and enables Send.
  // First try the browser's own "insert text" command, which replaces the selection
  // and fires a real input event. If that doesn't take, set the value directly and
  // fire the input event ourselves. Either way, make sure an input event was fired.
  function putText(box, text) {
    let inputEvents = 0;
    const countInput = () => { inputEvents += 1; };
    box.addEventListener('input', countInput);

    box.focus();
    box.select(); // replace whatever is already in the box
    let inserted = false;
    try {
      inserted = document.execCommand('insertText', false, text) && box.value === text;
    } catch (err) {
      log('Fill: insertText command threw:', err.message);
    }
    log('Fill: browser insertText command →', inserted ? 'worked' : 'did not take, setting the value directly');

    if (!inserted) {
      // Use the native setter so a framework watching the value sees the change.
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setValue.call(box, text);
    }
    if (inputEvents === 0) {
      box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      log('Fill: fired an input event');
    } else {
      log('Fill: input event fired by the browser');
    }

    box.removeEventListener('input', countInput);
    box.setSelectionRange(text.length, text.length); // cursor at the end, ready to edit
    box.focus();
    return box.value === text;
  }

  function fill(noteBox, note, found) {
    if (noteBox.value) log('Fill: the note box already had text; replacing it.');
    const filled = putText(noteBox, note);
    log('Result:', filled ? 'filled. Review the note and click Send yourself.' : 'the note box did not take the text.');
    return filled ? { ok: true, ...found } : { ok: false, reason: 'not-accepted', ...found };
  }

  // ---------- V2: clicking ----------

  // Waits until find() returns something, checking every 100 ms, for up to timeoutMs.
  async function waitFor(what, find, timeoutMs = WAIT_TIMEOUT_MS) {
    const start = performance.now();
    log(`Wait: waiting up to ${timeoutMs / 1000}s for ${what}…`);
    for (;;) {
      const result = find();
      if (result) {
        log(`Wait: ${what} appeared after ${Math.round(performance.now() - start)} ms`);
        return result;
      }
      if (performance.now() - start >= timeoutMs) {
        log(`Wait: ${what} did not appear within ${timeoutMs / 1000}s`);
        return null;
      }
      await sleep(100);
    }
  }

  // Pauses 0.7–1.6 s like a person would, then clicks with the full sequence of
  // pointer and mouse events a real click produces. Refuses anything labelled Send
  // or Pending (clicking Pending offers to withdraw the invite).
  // Returns false (and clicks nothing) if the element is gone or hidden after the pause.
  async function humanClick(el, what) {
    const label = `${S.text(el)} ${el.getAttribute('aria-label') ?? ''}`;
    const refused = label.match(/\b(send|pending)\b/i);
    if (refused) {
      warn(`Click: refused to click ${what} because its label mentions ${refused[1]}: "${label.trim()}"`);
      return false;
    }

    const pause = Math.round(PAUSE_MIN_MS + Math.random() * (PAUSE_MAX_MS - PAUSE_MIN_MS));
    log(`Pause: ${pause} ms before clicking ${what}`);
    await sleep(pause);

    if (!el.isConnected || !S.isVisible(el)) {
      log(`Click: ${what} disappeared during the pause; not clicking.`);
      return false;
    }

    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width * (0.35 + Math.random() * 0.3);
    const y = rect.top + rect.height * (0.35 + Math.random() * 0.3);
    const mouse = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
    const pointer = { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerover', pointer));
    el.dispatchEvent(new MouseEvent('mouseover', mouse));
    el.dispatchEvent(new PointerEvent('pointerdown', pointer));
    el.dispatchEvent(new MouseEvent('mousedown', mouse));
    el.dispatchEvent(new PointerEvent('pointerup', pointer));
    el.dispatchEvent(new MouseEvent('mouseup', mouse));
    el.click();
    log(`Click: clicked ${what}`);
    return true;
  }

  // Describes an element's attributes for the log (helps capture the More menu).
  function describe(el) {
    const attrs = ['href', 'aria-label', 'role', 'componentkey']
      .map((name) => (el.hasAttribute(name) ? `${name}="${el.getAttribute(name)}"` : null))
      .filter(Boolean);
    return `<${el.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  }

  // Clicks this person's Connect: the top-card link, or More → the menu's Connect.
  // Returns true once Connect has been clicked, false if no Connect was found.
  async function clickConnect(topCard) {
    const link = S.connectLinkToClick(topCard);
    log('Connect: looked for a visible Connect link in the top card →', link ? describe(link) : 'not found');
    if (link) return humanClick(link, 'Connect (top card)');

    const more = S.moreButton(topCard);
    log('Connect: looked for a visible More button in the top card →', more ? describe(more) : 'not found');
    if (!more) return false;

    // Record what the page adds after More is clicked: the menu is only created then.
    const added = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) added.push(...r.addedNodes);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    try {
      if (!(await humanClick(more, 'More (top card)'))) return false;
      log('More: aria-expanded is now', more.getAttribute('aria-expanded'));

      let items = [];
      const menuConnect = await waitFor('the Connect item in the More menu', () => {
        items = S.menuConnectItems(added, topCard);
        return items.length === 1 ? items[0] : null;
      });
      if (!menuConnect) {
        if (items.length > 1) {
          log(`Connect: found ${items.length} possible Connect items after More, not sure which is right:`,
            items.map(describe));
        } else {
          log('Connect: no Connect item appeared in the More menu.');
        }
        return false;
      }
      log('Connect: menu item found →', describe(menuConnect));
      return humanClick(menuConnect, 'Connect (More menu)');
    } finally {
      observer.disconnect();
    }
  }

  // Opens Connect → Add a note. Returns { noteBox } or { reason }.
  async function openNoteBox(topCard) {
    // If the first dialog ("Add a note to your invitation?") is already open, Connect
    // was clicked already: go straight to Add a note.
    let addNote = S.addNoteButton();
    if (addNote) {
      log('Dialog: the "Add a note?" dialog is already open; not clicking Connect again.');
    } else {
      if (!(await clickConnect(topCard))) return { reason: 'no-connect' };

      const next = await waitFor('"Add a note" or the note box', () => S.noteBox() || S.addNoteButton());
      if (!next) return { reason: 'no-add-note' };
      if (next.tagName === 'TEXTAREA') {
        log('Dialog: the note box appeared straight away; skipping Add a note.');
        return { noteBox: next };
      }
      addNote = next;
    }

    log('Dialog: found Add a note →', describe(addNote));
    if (!(await humanClick(addNote, 'Add a note'))) return { reason: 'no-add-note' };

    const noteBox = await waitFor('the note box', () => S.noteBox());
    return noteBox ? { noteBox } : { reason: 'no-note-box-after-add' };
  }

  // Tells the popup (if still open) that clicking has started. Not a network request:
  // a message inside the extension.
  function tellPopup(status) {
    try {
      chrome.runtime.sendMessage({ reachoutStatus: status }).catch(() => {});
    } catch {
      // popup closed: only the status message is lost
    }
  }

  // ---------- run ----------

  async function run({ template, alsoConnect }) {
    startedAt = performance.now();
    log('---- Reachout Tool ----', `"Also connect?" is ${alsoConnect ? 'on' : 'off'}`);

    // 1. Template
    if (!template || !template.trim()) {
      log('Template: none saved.');
      return { ok: false, reason: 'no-template' };
    }

    // 2. Note box already open → fill, whatever the switch says
    const openBox = S.noteBox();
    log('Note box: looked for textarea#custom-message inside #interop-outlet\'s shadow root →',
      openBox ? 'found' : 'not found');

    // 3. Switch off and no note box → V1's red
    if (!openBox && !alsoConnect) return { ok: false, reason: 'no-note-box' };

    // 4. Read name and company before any click
    const profile = readProfile();
    if (!profile.ok) return profile;
    const { found, topCard } = profile;

    const note = fillTemplate(template, found.firstName, found.company);
    log(`Fill: filled note is ${note.length} characters (limit ${NOTE_LIMIT})`);
    if (note.length > NOTE_LIMIT) {
      log('Result: too long, not filled.');
      return { ok: false, reason: 'too-long', length: note.length, ...found };
    }

    if (openBox) return fill(openBox, note, found);

    // 5a. Invite already pending → stop at once: no More, no clicks, Pending never clicked.
    const pending = S.pendingButton(topCard);
    log('Pending: looked for a visible "Pending" button in the top card →', pending
      ? `found <${pending.tagName.toLowerCase()}> text="${S.text(pending)}" aria-label="${pending.getAttribute('aria-label') ?? ''}" href="${pending.getAttribute('href') ?? ''}"`
      : 'not found');
    if (pending) {
      log('Stopped (pending). Nothing was clicked; the page is left as it is.');
      return { ok: false, reason: 'pending', ...found };
    }

    // 5b. Open Connect → Add a note
    tellPopup('opening');
    const opened = await openNoteBox(topCard);
    if (!opened.noteBox) {
      log(`Stopped (${opened.reason}). Nothing else was clicked; the page is left as it is.`);
      return { ok: false, reason: opened.reason, ...found };
    }

    // 6. Fill
    return fill(opened.noteBox, note, found);
  }

  // One run at a time: a second click while the first is still clicking through
  // is refused, so nothing gets clicked twice.
  globalThis.ReachoutRun = async (input) => {
    if (globalThis.ReachoutBusy) {
      console.log('[Reachout] Still working on the previous click; ignoring this one.');
      return { ok: false, reason: 'busy' };
    }
    globalThis.ReachoutBusy = true;
    try {
      return await run(input);
    } catch (err) {
      console.error('[Reachout] Unexpected error:', err);
      return { ok: false, reason: 'error' };
    } finally {
      globalThis.ReachoutBusy = false;
    }
  };
})();
