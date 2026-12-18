// Every way of finding the company and role on a job page, in one place, the way
// selectors.js is for LinkedIn profiles. When a job site changes its page, this is
// the file to fix (see PROJECT_SPEC.md §14.2).
//
// Rules for lookups: visible text, aria labels, alt text, the page title,
// componentkey endings, or the page's hidden job details. Never scrambled class
// names or #workspace paths. Nothing here is ever clicked.
//
// Injected again on every click, into the same isolated world, so it assigns to
// globalThis instead of declaring a top-level const.

globalThis.ReachoutJobSelectors = {
  // ---- helpers ----

  text(el) {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  },

  isVisible(el) {
    return el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0;
  },

  // "AI &amp; Automation" → "AI & Automation". DOMParser builds an inert document
  // (no scripts run, nothing is added to the page).
  decodeEntities(s) {
    if (!/&[#a-z0-9]+;/i.test(s)) return s;
    return new DOMParser().parseFromString(`<!doctype html><body>${s}`, 'text/html').body.textContent;
  },

  tidy(s) {
    return this.decodeEntities(String(s ?? '')).replace(/[\s ]+/g, ' ').trim();
  },

  // ---- 1. hidden job details (JSON-LD JobPosting), any site ----

  jsonLdScripts() {
    return [...document.querySelectorAll('script[type="application/ld+json"]')];
  },

  // Finds the first object with @type JobPosting, also inside arrays and @graph.
  findJobPosting(node) {
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = this.findJobPosting(item);
        if (found) return found;
      }
      return null;
    }
    if (node && typeof node === 'object') {
      const types = [].concat(node['@type'] ?? []);
      if (types.includes('JobPosting')) return node;
      if (node['@graph']) return this.findJobPosting(node['@graph']);
    }
    return null;
  },

  // { role, company } from the first JobPosting found, or null.
  jobPosting() {
    for (const script of this.jsonLdScripts()) {
      let data;
      try {
        data = JSON.parse(script.textContent);
      } catch {
        continue; // broken JSON in one script doesn't stop the others
      }
      const posting = this.findJobPosting(data);
      if (!posting) continue;
      let org = posting.hiringOrganization;
      if (Array.isArray(org)) org = org[0];
      const company = typeof org === 'string' ? org : org?.name;
      return { role: this.tidy(posting.title), company: this.tidy(company) };
    }
    return null;
  },

  // ---- which site rule applies ----

  site() {
    const host = location.hostname;
    if (host === 'job-boards.greenhouse.io') return 'greenhouse';
    if (/(^|\.)linkedin\.com$/.test(host) && location.pathname.startsWith('/jobs/')) return 'linkedin-jobs';
    if (host.endsWith('.myworkdayjobs.com')) return 'workday';
    return null;
  },

  // ---- 2c. Workday (*.myworkdayjobs.com): hidden job details, company checked ----

  workday: {
    // The company's Workday name: the first part of the address,
    // "acme.wd5.myworkdayjobs.com" → "acme". '' if the address has no name before .wdN.
    addressName() {
      const m = location.hostname.match(/^([^.]+)\.wd\d+\.myworkdayjobs\.com$/);
      return m ? m[1] : '';
    },
  },

  // ---- 2a. Greenhouse (job-boards.greenhouse.io): no hidden job details ----

  greenhouse: {
    // Role: the page's <h1>.
    role(J) {
      const h1 = [...document.querySelectorAll('h1')].find((el) => J.isVisible(el) && J.text(el));
      return h1 ? J.text(h1) : '';
    },

    // Company: page title "Job Application for <Role> at <Company>" → text after the last " at ".
    companyFromTitle(J) {
      const title = J.tidy(document.title);
      if (!title.startsWith('Job Application for ')) return '';
      const at = title.lastIndexOf(' at ');
      return at === -1 ? '' : title.slice(at + ' at '.length).trim();
    },

    // Backup: the logo's alt text "<Company> Logo".
    companyFromLogo(J) {
      const logo = [...document.querySelectorAll('img[alt$=" Logo"]')].find((img) => J.isVisible(img));
      return logo ? J.tidy(logo.getAttribute('alt').slice(0, -' Logo'.length)) : '';
    },
  },

  // ---- 2b. LinkedIn jobs (linkedin.com/jobs/…): no hidden job details ----

  linkedinJobs: {
    // This job's id, from the address only (/jobs/view/<id> or currentJobId=<id>).
    // Never from the page: it holds many other jobs' ids.
    jobId() {
      const fromPath = location.pathname.match(/\/jobs\/view\/(\d+)/);
      if (fromPath) return fromPath[1];
      const fromQuery = new URLSearchParams(location.search).get('currentJobId');
      return fromQuery && /^\d+$/.test(fromQuery) ? fromQuery : null;
    },

    // The company link at the top of the job: aria-label "Company, Acme.".
    // Prefers the one tied to this job (its componentkey ends in "-<id>"), since the
    // search page also lists other jobs. Returns { el, tiedToJob }.
    companyLink(J, jobId) {
      const links = [...document.querySelectorAll('a[aria-label^="Company, "]')].filter((a) => J.isVisible(a));
      const tied = jobId ? links.find((a) => (a.getAttribute('componentkey') ?? '').endsWith(`-${jobId}`)) : null;
      if (tied) return { el: tied, tiedToJob: true };
      return links[0] ? { el: links[0], tiedToJob: false } : null;
    },

    // "Company, Acme." → "Acme"
    companyFromLink(link) {
      return link.getAttribute('aria-label').replace(/^Company, /, '').replace(/\.$/, '').trim();
    },

    // Backup: the logo's label "Company logo for, Acme." (aria-label, or an <img>'s alt).
    // Prefers the one inside this job's company link, then one tied to this job.
    companyFromLogo(J, link, jobId) {
      const LOGO = '[aria-label^="Company logo for, "], img[alt^="Company logo for, "]';
      const all = [...document.querySelectorAll(LOGO)];
      const logo = (link && link.querySelector(LOGO))
        ?? (jobId && all.find((el) => el.closest(`[componentkey$="-${jobId}"]`)))
        ?? all.find((el) => J.isVisible(el));
      if (!logo) return '';
      const label = logo.getAttribute('aria-label') ?? logo.getAttribute('alt');
      return label.replace(/^Company logo for, /, '').replace(/\.$/, '').trim();
    },

    // Role from the tab title "<Role> | <Company> | LinkedIn": everything before the
    // second-to-last " | ". Only trusted if the title's company matches the company
    // found (on the search page the title may describe the search instead).
    // Returns { role, titleCompany }.
    roleFromTitle(J) {
      const title = J.tidy(document.title).replace(/^\(\d+\+?\)\s*/, ''); // "(3) …" unread-count prefix
      const parts = title.split(' | ');
      if (parts.length < 3 || parts[parts.length - 1] !== 'LinkedIn') return { role: '', titleCompany: '' };
      return { role: parts.slice(0, -2).join(' | ').trim(), titleCompany: parts[parts.length - 2].trim() };
    },

    // Backup: the first visible <p> after the company link (not inside it).
    roleAfterLink(J, link) {
      const p = [...document.querySelectorAll('p')].find((el) => (
        link.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
        && !link.contains(el)
        && J.isVisible(el)
        && J.text(el)
      ));
      return p ? J.text(p) : '';
    },

    // https://www.linkedin.com/jobs/view/<id>/, without tracking parts.
    cleanLink(jobId) {
      return `https://www.linkedin.com/jobs/view/${jobId}/`;
    },
  },
};
