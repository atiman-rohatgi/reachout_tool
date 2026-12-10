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
  // If the note box is inside an iframe, that frame's document and constructors are
  // used (its execCommand, its textarea value setter, its Event), not the top page's.
  function putTextInTextarea(box, text) {
    const doc = box.ownerDocument;
    const win = doc.defaultView;
    const inFrame = doc !== document;
    if (inFrame) log('Fill: the note box is inside an iframe; using that frame\'s document.');

    let inputEvents = 0;
    const countInput = () => { inputEvents += 1; };
    box.addEventListener('input', countInput);

    box.focus();
    box.select(); // replace whatever is already in the box
    let inserted = false;
    try {
      inserted = doc.execCommand('insertText', false, text) && box.value === text;
    } catch (err) {
      log('Fill: insertText command threw:', err.message);
    }
    log('Fill: browser insertText command →', inserted ? 'worked' : 'did not take, setting the value directly');

    if (!inserted) {
      // Use the native setter so a framework watching the value sees the change.
      const TextArea = win?.HTMLTextAreaElement ?? HTMLTextAreaElement;
      const setValue = Object.getOwnPropertyDescriptor(TextArea.prototype, 'value').set;
      setValue.call(box, text);
    }
    if (inputEvents === 0) {
      const InputEvent = win?.Event ?? Event;
      box.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      log('Fill: fired an input event');
    } else {
      log('Fill: input event fired by the browser');
    }

    box.removeEventListener('input', countInput);
    box.setSelectionRange(text.length, text.length); // cursor at the end, ready to edit
    box.focus();
    return box.value === text;
  }

  // ---- rich-text editor note box (since 2026-12-09) ----
  // The editor (tiptap/ProseMirror) keeps its own copy of the text and undoes direct
  // changes, so innerHTML/textContent are never set. Text goes in the way typing or
  // pasting would.

  // Whitespace and non-breaking spaces don't count when comparing text.
  const squash = (s) => s.replace(/[\s ]+/g, ' ').trim();

  // The editor's text as lines: each paragraph is a line, and a <br> inside a
  // paragraph is a line break (a <br> that's the paragraph's last child is just the
  // placeholder an empty or trailing line needs, not a break).
  function editorLines(box) {
    const textOf = (node) => [...node.childNodes].map((n) => {
      if (n.nodeType === Node.TEXT_NODE) return n.data;
      if (n.nodeName === 'BR') return n === node.lastChild ? '' : '\n';
      return n.nodeType === Node.ELEMENT_NODE ? textOf(n) : '';
    }).join('');
    const blocks = [...box.children].filter((el) => /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE)$/.test(el.tagName));
    if (!blocks.length) return textOf(box).split('\n');
    return blocks.flatMap((block) => textOf(block).split('\n'));
  }

  function checkEditor(box, note) {
    const lines = editorLines(box);
    const noteLines = note.split('\n');
    return {
      textOk: squash(lines.join(' ')) === squash(note),
      linesOk: lines.length === noteLines.length && lines.every((l, i) => squash(l) === squash(noteLines[i])),
      lineCount: lines.length,
    };
  }

  // Selects the editor's contents only (a Range over the editor, not the whole page).
  async function selectEditor(box, collapseToEnd = false) {
    const doc = box.ownerDocument;
    box.focus();
    const range = doc.createRange();
    range.selectNodeContents(box);
    if (collapseToEnd) range.collapse(false);
    const selection = doc.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    await sleep(30); // let the editor pick up the new selection
  }

  async function putTextInEditor(box, note) {
    const doc = box.ownerDocument;
    const win = doc.defaultView;
    const noteLineCount = note.split('\n').length;
    const multiline = noteLineCount > 1;
    const report = (step, check) => log(`Fill (editor): ${step} → text matches: ${check.textOk}`
      + (multiline ? `, line breaks kept: ${check.linesOk} (${check.lineCount} of ${noteLineCount} lines)` : ''));

    // 1. The editor's own "insert text" command, like typing.
    await selectEditor(box);
    try {
      doc.execCommand('insertText', false, note);
    } catch (err) {
      log('Fill (editor): insertText command threw:', err.message);
    }
    await sleep(50);
    let check = checkEditor(box, note);
    report('insertText command', check);

    // 2. Text didn't match: try once with a paste event carrying the note as plain text.
    if (!check.textOk) {
      await selectEditor(box);
      const data = new (win?.DataTransfer ?? DataTransfer)();
      data.setData('text/plain', note);
      const Paste = win?.ClipboardEvent ?? ClipboardEvent;
      box.dispatchEvent(new Paste('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
      await sleep(50);
      check = checkEditor(box, note);
      report('paste event', check);
    }

    // 3. Text is right but the line breaks were lost: type it line by line, with a
    //    paragraph break (what Enter does) between lines. Blank lines stay blank.
    if (check.textOk && multiline && !check.linesOk) {
      log('Fill (editor): line breaks were lost; typing the note line by line instead.');
      await selectEditor(box);
      doc.execCommand('delete');
      await sleep(10);
      const lines = note.split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        if (i > 0) {
          doc.execCommand('insertParagraph');
          await sleep(10);
        }
        if (lines[i]) {
          doc.execCommand('insertText', false, lines[i]);
          await sleep(10);
        }
      }
      await sleep(50);
      check = checkEditor(box, note);
      report('line by line', check);
    }

    if (multiline) {
      log('Fill (editor): line breaks came out as', check.linesOk
        ? `separate lines, ${check.lineCount} as in the template`
        : `${check.lineCount} line(s) instead of the template's ${noteLineCount}`);
    }

    await selectEditor(box, true); // cursor at the end, ready to edit
    return check.textOk;
  }

  async function fill(noteBox, note, found) {
    const editor = S.isEditor(noteBox);
    log('Fill: the note box is', editor
      ? `a rich-text editor${noteBox.classList.contains('ProseMirror') ? ' (tiptap/ProseMirror)' : ''}`
      : 'a textarea');
    const before = editor ? editorLines(noteBox).join('\n') : noteBox.value;
    if (squash(before)) log('Fill: the note box already had text; replacing it.');

    const filled = editor ? await putTextInEditor(noteBox, note) : putTextInTextarea(noteBox, note);

    await sleep(300); // give LinkedIn a moment to update its counter and Send
    log('After fill: LinkedIn counter →', S.noteCounterText(noteBox) ?? 'not found',
      '| Send button →', S.sendButtonState(noteBox), '(read only, never clicked)');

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

  // Logs where dialogs, "Add a note" buttons and textareas exist right now, across
  // all the places the dialog lookups search (selectors.js, "Connect dialog").
  function logDialogProbe(when) {
    const { placesSearched, interesting } = S.probeDialogs();
    log(`Dialog probe (${when}): searched ${placesSearched} places;`,
      interesting.length ? `${interesting.length} hold a dialog, "Add a note" or a textarea:` : 'none holds a dialog, "Add a note" or a textarea.',
      ...interesting);
  }

  // Opens Connect → Add a note. Returns { noteBox } or { reason }.
  async function openNoteBox(topCard) {
    // If the first dialog ("Add a note to your invitation?") is already open, Connect
    // was clicked already: go straight to Add a note.
    let addNote = S.findAddNoteButton();
    if (addNote) {
      log('Dialog: the "Add a note?" dialog is already open; not clicking Connect again.');
    } else {
      const addressBefore = location.href;
      if (!(await clickConnect(topCard))) return { reason: 'no-connect' };

      log('After Connect: page address', location.href === addressBefore ? 'unchanged' : 'CHANGED (the click navigated)');
      logDialogProbe('right after clicking Connect');

      const next = await waitFor('"Add a note" or the note box', () => S.findNoteBox() || S.findAddNoteButton());
      if (!next) {
        log('After Connect: page address', location.href === addressBefore ? 'still unchanged' : 'CHANGED (the click navigated)');
        logDialogProbe('after waiting');
        log('Text search: where "Add a note" appears anywhere →', S.findText('Add a note'));
        log(`Text search: where "${S.NOTE_TITLE}?" appears anywhere →`, S.findText(`${S.NOTE_TITLE}?`));
        return { reason: 'no-add-note' };
      }
      if (S.isNoteBoxElement(next.el)) {
        log('Dialog: the note box appeared straight away; skipping Add a note →', S.describeMatch(next));
        return { noteBox: next.el };
      }
      addNote = next;
    }

    log('Dialog: found Add a note →', S.describeMatch(addNote));

    // Add a note is now a link. Never click it if it would take the page elsewhere.
    const href = addNote.el.getAttribute('href');
    log('Dialog: Add a note href →', href === null ? '(none)' : `"${href}"`);
    if (S.hrefLeavesPage(href)) {
      warn('Dialog: Add a note links to another address, which would leave the page. Not clicking it.');
      return { reason: 'add-note-leaves-page' };
    }

    if (!(await humanClick(addNote.el, 'Add a note'))) return { reason: 'no-add-note' };

    const noteBox = await waitFor('the note box', () => S.findNoteBox());
    if (!noteBox) {
      logDialogProbe('after waiting for the note box');
      log(`Text search: where "${S.NOTE_TITLE}" appears anywhere →`, S.findText(S.NOTE_TITLE));
      return { reason: 'no-note-box-after-add' };
    }
    log('Dialog: found the note box →', S.describeMatch(noteBox));
    return { noteBox: noteBox.el };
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
    const openMatch = S.findNoteBox();
    log('Note box: looked for an open note box (shadow roots, iframes, page dialogs) →', S.describeMatch(openMatch));
    const openBox = openMatch?.el ?? null;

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
