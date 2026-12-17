// Job mode: runs in the tab when you click the extension icon on any page that
// isn't a LinkedIn profile. popup.js injects clean.js, job-selectors.js and this
// file, then calls globalThis.ReachoutReadJob(). The object it resolves to is what
// popup.js receives.
//
// Reads the company and role (PROJECT_SPEC.md §14.2):
//   1. the page's hidden job details (JSON-LD JobPosting);
//   2. a site rule (Greenhouse, LinkedIn jobs) for whatever is still missing.
// Works out the job's link (cleaned for LinkedIn) and only logs it.
// Makes no clicks and no network requests, and adds nothing to the page.
// Every step is logged to the tab's console with the prefix [Reachout].

(() => {
  const J = globalThis.ReachoutJobSelectors;
  const { cleanCompany } = globalThis.ReachoutClean;
  const WAIT_MS = 5000; // Workday fills in its hidden job details a moment after loading
  const POLL_MS = 250;

  let startedAt = performance.now();
  const since = () => `+${((performance.now() - startedAt) / 1000).toFixed(2)}s`;
  const log = (...args) => console.log('[Reachout]', since(), ...args);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const quoted = (s) => (s ? `"${s}"` : 'none');

  // Company names compared after cleanup, ignoring case: "Acme, Inc." = "acme".
  const sameCompany = (a, b) => Boolean(a && b) && cleanCompany(a).toLowerCase() === cleanCompany(b).toLowerCase();

  async function waitForJobPosting() {
    const start = performance.now();
    log(`Hidden job details: waiting up to ${WAIT_MS / 1000}s for them to appear…`);
    while (performance.now() - start < WAIT_MS) {
      await sleep(POLL_MS);
      const posting = J.jobPosting();
      if (posting) {
        log(`Hidden job details: appeared after ${Math.round(performance.now() - start)} ms`);
        return posting;
      }
    }
    log(`Hidden job details: none appeared within ${WAIT_MS / 1000}s`);
    return null;
  }

  // ---------- site rules ----------

  function greenhouseRule() {
    const G = J.greenhouse;
    const role = G.role(J);
    log('Greenhouse: role from the <h1> →', quoted(role));

    let company = G.companyFromTitle(J);
    log('Greenhouse: company from the page title "Job Application for … at …" →', quoted(company));
    let companySource = 'Greenhouse page title';
    if (!company) {
      company = G.companyFromLogo(J);
      log('Greenhouse: company from the logo\'s alt text "… Logo" (backup) →', quoted(company));
      companySource = 'Greenhouse logo (backup)';
    }
    return { company, companySource, role, roleSource: 'Greenhouse <h1>' };
  }

  function linkedinJobsRule(knownCompany) {
    const L = J.linkedinJobs;
    const jobId = L.jobId();
    log('LinkedIn job: job id from the address →', jobId ?? 'none');

    const link = L.companyLink(J, jobId);
    log('LinkedIn job: company link (aria-label "Company, …") →', link
      ? `"${link.el.getAttribute('aria-label')}"${link.tiedToJob ? ' (this job\'s, matched by its componentkey)' : ' (not tied to this job id)'}`
      : 'not found');

    let company = link ? L.companyFromLink(link.el) : '';
    let companySource = 'LinkedIn company link';
    if (!company) {
      company = L.companyFromLogo(J, link?.el, jobId);
      log('LinkedIn job: company from the logo label "Company logo for, …" (backup) →', quoted(company));
      companySource = 'LinkedIn logo label (backup)';
    }

    // Role: tab title, only if its company matches the company found.
    const companyToMatch = knownCompany || company;
    const { role: titleRole, titleCompany } = L.roleFromTitle(J);
    log('LinkedIn job: tab title "<Role> | <Company> | LinkedIn" → role', quoted(titleRole), '| company', quoted(titleCompany));
    let role = '';
    let roleSource = '';
    if (titleRole && sameCompany(titleCompany, companyToMatch)) {
      role = titleRole;
      roleSource = 'LinkedIn tab title';
    } else {
      if (titleRole) log(`LinkedIn job: the tab title's company doesn't match ${quoted(companyToMatch)}; not using its role.`);
      if (link) {
        role = L.roleAfterLink(J, link.el);
        roleSource = 'first <p> after the company link (backup)';
        log('LinkedIn job: role from the first <p> after the company link (backup) →', quoted(role));
      }
    }

    return { company, companySource, role, roleSource, jobId };
  }

  // ---------- run ----------

  globalThis.ReachoutReadJob = async () => {
    startedAt = performance.now();
    log('---- Reachout Tool: job mode ----', location.hostname);

    const site = J.site();
    log('Site rule for this page →', site ?? 'none');

    // 1. Hidden job details. Waited for only when no site rule applies: the sites
    //    with a rule (Greenhouse, LinkedIn jobs) don't have them.
    let posting = J.jobPosting();
    log('Hidden job details (JSON-LD JobPosting) →', posting
      ? `role ${quoted(posting.role)}, company ${quoted(posting.company)}`
      : 'not found');
    if (!posting && !site) {
      posting = await waitForJobPosting();
      if (posting) log('Hidden job details →', `role ${quoted(posting.role)}, company ${quoted(posting.company)}`);
    }

    let company = posting?.company ?? '';
    let role = posting?.role ?? '';
    let companySource = company ? 'hidden job details' : '';
    let roleSource = role ? 'hidden job details' : '';
    let jobId = null;

    // 2. Site rule, for whatever is still missing.
    if (site && (!company || !role)) {
      const rule = site === 'greenhouse' ? greenhouseRule() : linkedinJobsRule(company);
      jobId = rule.jobId ?? null;
      if (!company && rule.company) {
        company = rule.company;
        companySource = rule.companySource;
      }
      if (!role && rule.role) {
        role = rule.role;
        roleSource = rule.roleSource;
      }
    } else if (site === 'linkedin-jobs') {
      jobId = J.linkedinJobs.jobId();
    }

    // Clean the company the same way as on profiles (legal suffixes, brackets).
    if (company) {
      const cleaned = cleanCompany(company);
      if (cleaned !== company) log(`Company: cleaned up "${company}" → "${cleaned}"`);
      company = cleaned;
    }

    // The link: cleaned for LinkedIn jobs, the page address as it is elsewhere.
    let link = location.href;
    if (site === 'linkedin-jobs') {
      if (jobId) link = J.linkedinJobs.cleanLink(jobId);
      else log('Link: no job id in the address; using the page address as it is.');
    }

    log('Company →', quoted(company), companySource ? `(from ${companySource})` : '');
    log('Role →', quoted(role), roleSource ? `(from ${roleSource})` : '');
    log('Link (not shown in the popup) →', link);
    log('Result:', company || role ? 'job found.' : 'couldn\'t find the job on this page.');

    return { found: Boolean(company || role), company, role, link, companySource, roleSource };
  };
})();
