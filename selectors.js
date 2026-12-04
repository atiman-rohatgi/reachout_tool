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

  // Connect is a link, aria-label "Invite Jane Doe to connect". The top card holds
  // more than one copy (for different layouts), so prefer the visible one.
  CONNECT_LINK:
    'a[href*="/preload/custom-invite/?vanityName="][aria-label^="Invite "][aria-label$=" to connect"]',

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

  // ---- Connect dialog ----

  // The note box lives inside the shadow root of #interop-outlet, so a plain
  // document.querySelector('#custom-message') can't see it.
  noteBox() {
    const outlet = document.getElementById('interop-outlet');
    return outlet?.shadowRoot?.querySelector('textarea#custom-message') ?? null;
  },
};
