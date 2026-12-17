// Text cleanup shared by both modes (LinkedIn profiles and job pages).
// popup.js injects this file before fill.js (profiles) or job.js (job pages).
// Assigns to globalThis because the file is injected again on every click, into
// the same isolated world (a second top-level `const` would throw).

globalThis.ReachoutClean = (() => {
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

  return { cleanCompany };
})();
