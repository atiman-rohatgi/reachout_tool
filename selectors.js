// Every way of finding things on LinkedIn's page, in one place.
// When LinkedIn changes its layout, this is the file to fix (see PROJECT_SPEC.md §13).
//
// Rules for lookups:
// - Use aria labels, ids, href patterns, componentkey endings or visible text.
//   Never LinkedIn's scrambled CSS class names.
// - Search inside the relevant section (top card, Experience), never the whole page:
//   the page holds hidden duplicates and other people's cards.
//
// popup.js injects this file (then fill.js) on every click, into the same isolated
// world each time, so it assigns to globalThis instead of declaring a top-level const
// (a second `const` declaration would throw).

globalThis.ReachoutSelectors = {
  // ---- helpers ----

  // Text of an element with runs of whitespace collapsed.
  text(el) {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  },

  isVisible(el) {
    return el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0;
  },

  // First visible element of a list, else the first one, else null.
  preferVisible(elements) {
    return elements.find((el) => this.isVisible(el)) ?? elements[0] ?? null;
  },

  // ---- top card: the block with the photo, name, headline and buttons ----

  // componentkey ends in "Topcard" (the start holds a per-person id).
  TOP_CARD: '[componentkey$="Topcard"]',

  topCard() {
    return document.querySelector(this.TOP_CARD);
  },

  // The full name is the <h2> inside the top card.
  // (A <p> with the name also exists in a small header elsewhere; not used.)
  nameHeading(topCard) {
    return this.preferVisible([...topCard.querySelectorAll('h2')]);
  },

  // Connect: aria-label "Invite Jane Doe to connect", recognized by that label only.
  // (Until 2026-12-08 the href held /preload/custom-invite/; since 2026-12-09 it's
  // just the profile URL, so the href isn't used.) Other people's cards carry the
  // same kind of label, so this is only ever searched inside the top card. The top
  // card holds more than one copy (for different layouts), so prefer the visible one.
  CONNECT_LINK: '[aria-label^="Invite "][aria-label$=" to connect"]',

  connectLink(topCard) {
    return this.preferVisible([...topCard.querySelectorAll(this.CONNECT_LINK)]);
  },

  // "Invite Jane Doe to connect" → "Jane Doe"
  connectLabelName(link) {
    const match = link.getAttribute('aria-label').match(/^Invite (.+) to connect$/);
    return match ? match[1].trim() : null;
  },

  // Headline: the first <p> after the name heading that isn't a "· 2nd" degree line.
  // Prefer the visible one; hidden duplicates follow it.
  headline(topCard, heading) {
    const candidates = [...topCard.querySelectorAll('p')].filter((p) => {
      const isAfterHeading = heading.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING;
      const text = this.text(p);
      return isAfterHeading && text && !text.startsWith('·');
    });
    return this.preferVisible(candidates);
  },

  // Company line on the right of the top card: a clickable block (role="button")
  // with an icon whose id starts with "company-accent". The school line below it
  // uses "school-accent", which this skips.
  topCardCompanyLine(topCard) {
    const lines = [...topCard.querySelectorAll('svg[id^="company-accent"]')]
      .map((icon) => icon.closest('[role="button"]'))
      .filter(Boolean);
    return this.preferVisible(lines);
  },

  // The company name is the <p> inside that block. With several current jobs,
  // LinkedIn shows "Acme + 2 more"; keep only the first company.
  companyLineName(line) {
    return this.text(line.querySelector('p')).replace(/\s*\+\s*\d+\s+more$/i, '').trim();
  },

  // ---- Experience section (loaded later than the top card; may be missing) ----

  experienceSection() {
    return document.querySelector('[componentkey$="ExperienceTopLevelSection"]');
  },

  // Each job is a block whose componentkey starts with "entity-collection-item".
  firstExperienceEntry(section) {
    return section.querySelector('[componentkey^="entity-collection-item"]');
  },

  // The entry's logo has aria-label "Acme logo" → "Acme".
  entryLogoCompany(entry) {
    const logo = entry.querySelector('[role="img"][aria-label$=" logo"]');
    return logo ? logo.getAttribute('aria-label').slice(0, -' logo'.length).trim() : '';
  },

  // Texts of the entry's <p> lines: job title, company, dates, location, ….
  entryLines(entry) {
    return [...entry.querySelectorAll('p')].map((p) => this.text(p)).filter(Boolean);
  },

  // Only visible elements: V2 never clicks a hidden copy.
  visibleOnly(elements) {
    return elements.filter((el) => this.isVisible(el));
  },

  // ---- V2: what gets clicked (only these, nothing else) ----

  // This person's Connect link in the top card, visible copies only.
  // Absent on profiles where Connect is under More.
  connectLinkToClick(topCard) {
    return this.visibleOnly([...topCard.querySelectorAll(this.CONNECT_LINK)])[0] ?? null;
  },

  // Pending in the top card (an invite was already sent): a visible button or link
  // whose text is exactly "Pending" or whose aria-label starts with "Pending".
  // Only ever looked at, NEVER clicked: clicking it offers to withdraw the invite.
  pendingButton(topCard) {
    const candidates = [...topCard.querySelectorAll('button, a, [role="button"]')].filter(
      (el) => this.text(el) === 'Pending' || (el.getAttribute('aria-label') ?? '').startsWith('Pending'),
    );
    return this.visibleOnly(candidates)[0] ?? null;
  },

  // More in the top card: a button labelled "More" (aria-label or its visible text).
  // The same label is used elsewhere (top navigation), so only the top card is searched.
  moreButton(topCard) {
    const buttons = [...topCard.querySelectorAll('button')].filter(
      (b) => b.getAttribute('aria-label') === 'More' || this.text(b) === 'More',
    );
    return this.visibleOnly(buttons)[0] ?? null;
  },

  // The More menu isn't in the page until More is clicked; it's then added outside
  // the top card under a generated id, so it can't be found by id or position.
  // Recognized instead as: among the elements added to the page after More was
  // clicked, a visible link/button/menu item whose text is exactly "Connect",
  // outside the top card and outside the "More profiles for you" sidebar.
  // Returns every match; the caller only clicks when there is exactly one.
  menuConnectItems(addedNodes, topCard) {
    const ITEM = 'a, button, [role="menuitem"]';
    const found = new Set();
    for (const root of addedNodes) {
      if (root.nodeType !== Node.ELEMENT_NODE || !root.isConnected) continue;
      const items = root.matches(ITEM) ? [root, ...root.querySelectorAll(ITEM)] : [...root.querySelectorAll(ITEM)];
      for (const item of items) {
        if (
          this.text(item) === 'Connect'
          && !topCard.contains(item)
          && !item.closest('[componentkey^="profileAside"]')
          && this.isVisible(item)
        ) {
          found.add(item);
        }
      }
    }
    return [...found];
  },

  // ---- Connect dialog ----
  //
  // Until 2026-12-08 the dialog lived in #interop-outlet's shadow root. After
  // LinkedIn restyled it (2026-12-09) it may have moved, so the dialog's parts are
  // searched in these places, in this order, and the first visible match wins:
  //   1. #interop-outlet's shadow root (the old place)
  //   2. any other open shadow root in the page, nested ones included
  //   3. same-origin iframes' documents, and shadow roots inside them
  //   4. page dialogs: [role="dialog"], [role="alertdialog"], <dialog>, [aria-modal="true"]
  // Each match comes back as { el, place, host } so the log can say where it was.

  PAGE_DIALOGS: '[role="dialog"], [role="alertdialog"], dialog, [aria-modal="true"]',
  NOTE_TITLE: 'Add a note to your invitation', // step 2 dialog title (step 1 ends in "?")
  NOTE_PLACEHOLDER: 'Ex: We know each other',

  // Every open shadow root under root, nested ones included.
  allShadowRoots(root) {
    const found = [];
    const visit = (r) => {
      for (const el of r.querySelectorAll('*')) {
        if (el.shadowRoot) {
          found.push({ host: el, root: el.shadowRoot });
          visit(el.shadowRoot);
        }
      }
    };
    visit(root);
    return found;
  },

  // The four places above, in order.
  dialogPlaces() {
    const places = [];
    const interopHost = document.getElementById('interop-outlet');
    if (interopHost?.shadowRoot) {
      places.push({ place: '1: #interop-outlet shadow root', host: interopHost, root: interopHost.shadowRoot });
    }

    const shadows = this.allShadowRoots(document);
    for (const s of shadows) {
      if (s.host !== interopHost) places.push({ place: '2: other shadow root', ...s });
    }

    for (const r of [document, ...shadows.map((s) => s.root)]) {
      for (const frame of r.querySelectorAll('iframe')) {
        let doc = null;
        try {
          doc = frame.contentDocument; // null for other-origin frames
        } catch {
          doc = null;
        }
        if (!doc?.documentElement) continue;
        places.push({ place: '3: same-origin iframe', host: frame, root: doc });
        for (const s of this.allShadowRoots(doc)) {
          places.push({ place: '3: shadow root inside iframe', ...s });
        }
      }
    }

    for (const dialog of document.querySelectorAll(this.PAGE_DIALOGS)) {
      places.push({ place: '4: page dialog', host: dialog, root: dialog });
    }
    return places;
  },

  // First visible match of findIn(root) across the places, or null.
  findInDialogPlaces(findIn) {
    for (const p of this.dialogPlaces()) {
      const el = findIn(p.root);
      if (el) return { el, place: p.place, host: p.host };
    }
    return null;
  },

  // "Add a note" in the first Connect dialog: a visible link or button whose text or
  // aria-label is exactly "Add a note". Since 2026-12-09 it's an <a> wrapping
  // <span>Add a note</span>, in a native <dialog> in the page (place 4).
  ADD_NOTE_ITEM: 'a, button, [role="button"]',

  isAddNote(el) {
    return this.text(el) === 'Add a note' || el.getAttribute('aria-label') === 'Add a note';
  },

  findAddNoteButton() {
    return this.findInDialogPlaces((root) => [...root.querySelectorAll(this.ADD_NOTE_ITEM)].find(
      (el) => this.isAddNote(el) && this.isVisible(el),
    ));
  },

  // Whether following this href would leave the page. Fine: no href, "", "#…", or
  // the current profile's own address. Anything else would navigate away.
  hrefLeavesPage(href) {
    if (href === null || href.trim() === '' || href.trim().startsWith('#')) return false;
    let url;
    try {
      url = new URL(href, location.href);
    } catch {
      return true; // unreadable address: treat as leaving
    }
    const path = (p) => p.replace(/\/+$/, '');
    return !(url.origin === location.origin && path(url.pathname) === path(location.pathname));
  },

  // The note box. Since 2026-12-09 it's a rich-text editor, not a textarea:
  //   <div contenteditable="true" role="textbox" aria-placeholder="Ex: We know each other from...">
  // inside the open page <dialog>. Accepted, visible only:
  //   1. an editor ([contenteditable="true"][role="textbox"]) whose aria-placeholder
  //      starts "Ex: We know each other", or that sits in the dialog titled
  //      "Add a note to your invitation";
  //   2. fallback, in case LinkedIn switches back: a textarea that is #custom-message,
  //      or has that placeholder, or sits in that dialog.
  // Never just any textarea: a same-origin iframe on the page holds an unrelated one.
  // The open <dialog> (dialog[open]) is searched first; the page has several <dialog>s.
  EDITOR: '[contenteditable="true"][role="textbox"]',

  isEditor(el) {
    return el?.matches?.(this.EDITOR) ?? false;
  },

  isNoteBoxElement(el) {
    return el?.tagName === 'TEXTAREA' || this.isEditor(el);
  },

  // Whether a dialog shows the exact text "Add a note to your invitation".
  dialogHasNoteTitle(dialog) {
    const walker = dialog.ownerDocument.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.data.trim() === this.NOTE_TITLE) return true;
    }
    return false;
  },

  noteBoxIn(root) {
    const inTitledDialog = (el) => {
      const dialog = el.closest(this.PAGE_DIALOGS);
      return Boolean(dialog) && this.dialogHasNoteTitle(dialog);
    };
    const hasPlaceholder = (el, attr) => (el.getAttribute(attr) ?? '').startsWith(this.NOTE_PLACEHOLDER);

    const editors = [...root.querySelectorAll(this.EDITOR)].filter((el) => this.isVisible(el));
    const editor = editors.find((el) => hasPlaceholder(el, 'aria-placeholder')) ?? editors.find(inTitledDialog);
    if (editor) return editor;

    const boxes = [...root.querySelectorAll('textarea')].filter((t) => this.isVisible(t));
    return boxes.find((t) => t.id === 'custom-message')
      ?? boxes.find((t) => hasPlaceholder(t, 'placeholder'))
      ?? boxes.find(inTitledDialog)
      ?? null;
  },

  findNoteBox() {
    for (const dialog of document.querySelectorAll('dialog[open]')) {
      const el = this.noteBoxIn(dialog);
      if (el) return { el, place: 'open page <dialog> (searched first)', host: dialog };
    }
    return this.findInDialogPlaces((root) => this.noteBoxIn(root));
  },

  // ---- read only, for the log after filling (NEVER clicked) ----

  // The dialog (or root) holding the note box.
  noteDialog(box) {
    return box.closest(this.PAGE_DIALOGS) ?? box.getRootNode();
  },

  // LinkedIn's character counter in the note's dialog, e.g. "251/300".
  noteCounterText(box) {
    const dialog = this.noteDialog(box);
    const doc = box.ownerDocument;
    const walker = doc.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const t = node.data.trim();
      if (/^\d+\s*\/\s*300$/.test(t)) return t;
    }
    return null;
  },

  // Whether the dialog's Send button is enabled. Only looked at, never clicked.
  sendButtonState(box) {
    const send = [...this.noteDialog(box).querySelectorAll('button, [role="button"]')]
      .find((b) => this.text(b) === 'Send' && this.isVisible(b));
    if (!send) return 'not found';
    return send.disabled || send.getAttribute('aria-disabled') === 'true' ? 'disabled' : 'enabled';
  },

  // For the log: "<tag id=… aria-label=… placeholder=…>".
  describeEl(el) {
    if (!el) return 'none';
    const attrs = ['id', 'role', 'aria-label', 'placeholder', 'aria-placeholder']
      .map((name) => (el.getAttribute?.(name) ? `${name}="${el.getAttribute(name)}"` : null))
      .filter(Boolean);
    return `<${el.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  },

  // For the log: where a match was found.
  describeMatch(match) {
    return match
      ? `${this.describeEl(match.el)} in place ${match.place}, host ${this.describeEl(match.host)}`
      : 'not found';
  },

  // ---- diagnostics (logging only; nothing found here is ever clicked) ----

  // A summary of every place that holds a dialog, an "Add a note" link/button, a
  // textarea, or an editable element (contenteditable) inside a dialog. The last one
  // shows whether the note box is no longer a textarea.
  probeDialogs() {
    const places = this.dialogPlaces();
    const tag = (el) => `${this.describeEl(el)}${this.isVisible(el) ? '' : ' (hidden)'}`;
    const interesting = places
      .map((p) => ({
        place: p.place,
        host: this.describeEl(p.host),
        dialogs: p.root.querySelectorAll(this.PAGE_DIALOGS).length + (p.place.startsWith('4') ? 1 : 0),
        addNote: [...p.root.querySelectorAll(this.ADD_NOTE_ITEM)]
          .filter((el) => this.isAddNote(el))
          .map((el) => `${tag(el)} href="${el.getAttribute('href') ?? ''}"`),
        textareas: [...p.root.querySelectorAll('textarea')].map(tag),
        // Class names only go in the log, as a hint; they're never used to find anything.
        editablesInDialog: [...p.root.querySelectorAll('[contenteditable]:not([contenteditable="false"])')]
          .filter((el) => el.closest(this.PAGE_DIALOGS))
          .map((el) => `${tag(el)}${el.classList.contains('ProseMirror') ? ' (tiptap/ProseMirror editor)' : ''}`),
      }))
      .filter((s) => s.dialogs || s.addNote.length || s.textareas.length || s.editablesInDialog.length);
    return { placesSearched: places.length, interesting };
  },

  // Where a piece of visible text appears anywhere (page, shadow roots, same-origin
  // iframes), as the element holding it. Used to find "Add a note" if the lookup misses.
  findText(target) {
    const roots = [document, ...this.allShadowRoots(document).map((s) => s.root)];
    for (const frame of document.querySelectorAll('iframe')) {
      try {
        if (frame.contentDocument?.documentElement) roots.push(frame.contentDocument);
      } catch {
        // other-origin frame
      }
    }
    const hits = [];
    for (const root of roots) {
      const doc = root.ownerDocument ?? root;
      const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.data.trim() === target) {
          const el = node.parentElement;
          const container = el.getRootNode();
          hits.push({
            element: this.describeEl(el),
            role: el.getAttribute('role'),
            clickableAncestor: this.describeEl(el.closest('button, a, [role="button"]')),
            root: container === document ? 'page' : container.host ? `shadow root of ${this.describeEl(container.host)}` : 'iframe',
            visible: this.isVisible(el),
          });
        }
      }
    }
    return hits;
  },
};
