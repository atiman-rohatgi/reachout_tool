// Runs in the LinkedIn tab when you click the extension icon. popup.js injects
// selectors.js first, then this file. The value of the last expression (the
// object returned below) is what popup.js receives.
//
// M2: reads the first name and company and reports them. It doesn't fill anything.
// Every step is logged to the tab's console with the prefix [Reachout].

(() => {
  const S = globalThis.ReachoutSelectors;
  const log = (...args) => console.log('[Reachout]', ...args);
  const warn = (...args) => console.warn('[Reachout]', ...args);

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
        const name = fromLogo || lines[1] || '';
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

  // ---------- run ----------

  log('---- Reachout Tool: reading the profile ----');

  log('Note box: looked for textarea#custom-message inside #interop-outlet\'s shadow root →',
    S.noteBox() ? 'found' : 'not found (not used until M3)');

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

  log(`Result: "${name.first}" · "${cleaned}" (company from ${company.source})`);
  return { ok: true, firstName: name.first, company: cleaned, companySource: company.source };
})();
