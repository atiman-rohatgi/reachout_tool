// Popup: opens when you click the toolbar icon. Two modes, decided by the page:
// - LinkedIn profile (linkedin.com/in/…): runs fill.js (with selectors.js and
//   clean.js) in the current tab right away and shows one line: Filled (green),
//   Not filled + reason (red) or Paused.
// - Any other page (job mode): runs job.js (with job-selectors.js and clean.js) and
//   shows the job's Company and Role as editable fields, or red "couldn't find the
//   job on this page".
// - Settings view: template box, pause switch and "Also connect?" switch.
//
// Settings live in chrome.storage.sync:
//   template    (string)  - saved exactly as typed, only when Save is clicked
//   paused      (boolean) - saved as soon as the switch is flipped. Pauses the
//                           profile mode only; job pages are still read.
//   alsoConnect (boolean) - on by default; saved as soon as the switch is flipped.
//                           On: open Connect → Add a note before filling (V2).
//                           Off: only fill a note box you opened yourself (V1).
//
// Google Sheet settings live in chrome.storage.LOCAL (this computer only, not
// synced), saved with their own Save button:
//   sheetUrl, sheetSecret, sheetTab, colCompany, colRole, colLink
// The link and secret word are only ever read from storage and sent with a save.
// They're never logged, shown in a message, or written anywhere else.

const DEFAULTS = { template: '', paused: false, alsoConnect: true };
const SHEET_DEFAULTS = { sheetUrl: '', sheetSecret: '', sheetTab: '', colCompany: 'B', colRole: 'C', colLink: 'E' };
const CLOSE_AFTER_GREEN_MS = 1500;
const SAVE_TIMEOUT_MS = 20000; // Apps Script can take several seconds to start up
// Light check: an Apps Script web app link (also the Google Workspace form with /a/<domain>/).
const WEB_APP_LINK = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec\/?$/;

const el = {
  statusView: document.getElementById('status-view'),
  settingsView: document.getElementById('settings-view'),
  status: document.getElementById('status'),
  openSettings: document.getElementById('open-settings'),
  back: document.getElementById('back'),
  template: document.getElementById('template'),
  save: document.getElementById('save'),
  saveNote: document.getElementById('save-note'),
  paused: document.getElementById('paused'),
  alsoConnect: document.getElementById('also-connect'),
  jobFields: document.getElementById('job-fields'),
  jobCompany: document.getElementById('job-company'),
  jobCompanyNote: document.getElementById('job-company-note'),
  jobRole: document.getElementById('job-role'),
  jobSave: document.getElementById('job-save'),
  sheetUrl: document.getElementById('sheet-url'),
  sheetSecret: document.getElementById('sheet-secret'),
  sheetTab: document.getElementById('sheet-tab'),
  colCompany: document.getElementById('col-company'),
  colRole: document.getElementById('col-role'),
  colLink: document.getElementById('col-link'),
  sheetSave: document.getElementById('sheet-save'),
  sheetNote: document.getElementById('sheet-note'),
};

let saveNoteTimer = null;
let lastStatus = null; // last result shown, so Back doesn't run the script again
let mode = null; // 'profile' or 'job', decided by the page when the popup opens
let jobLink = null; // the job's link from job.js (M8): saved with the job, never shown

function loadSheetSettings() {
  return chrome.storage.local.get(SHEET_DEFAULTS);
}

// A LinkedIn profile: linkedin.com/in/…
function isProfilePage(url) {
  try {
    const u = new URL(url);
    return /(^|\.)linkedin\.com$/.test(u.hostname) && u.pathname.startsWith('/in/');
  } catch {
    return false;
  }
}

function loadSettings() {
  return chrome.storage.sync.get(DEFAULTS);
}

function showStatus(text) {
  el.status.textContent = text;
}

// Red messages for each reason fill.js can report.
function redReason(result) {
  switch (result?.reason) {
    case 'no-template': return 'add your template in settings first';
    case 'no-note-box': return 'open Connect → Add a note first';
    case 'no-name': return 'couldn’t find the name';
    case 'no-company': return 'couldn’t find the company';
    case 'too-long': return `the note would be ${result.length} characters (limit 300)`;
    case 'not-accepted': return 'the note box didn’t take the text';
    case 'pending': return 'invite already pending';
    case 'no-connect': return 'no Connect option (invite pending, already connected, or Follow-only)';
    case 'no-add-note': return 'Add a note didn’t appear after Connect';
    case 'add-note-leaves-page': return 'Add a note links to another page, so it wasn’t clicked (see the tab’s console)';
    case 'no-note-box-after-add': return 'the note box didn’t appear after Add a note';
    case 'busy': return 'still working on the last click';
    default: return 'something went wrong (see the tab’s console)';
  }
}

// Click → profile or job mode, decided by the current tab's address.
async function run() {
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (err) {
    showStatus(`🔴 Can’t run on this page (${err.message})`);
    return;
  }
  mode = isProfilePage(tab?.url) ? 'profile' : 'job';
  if (mode === 'profile') await runProfile();
  else await runJob(tab);
}

// Job mode: read the company and role, show them as editable fields with Save.
// The link is worked out in the page (job.js) and saved with them, never shown.
async function runJob(tab) {
  showStatus('Reading the job…');
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ['clean.js', 'job-selectors.js', 'job.js'] });
    const [injection] = await chrome.scripting.executeScript({
      target,
      func: () => globalThis.ReachoutReadJob(),
    });
    const result = injection?.result;

    if (result?.found) {
      el.jobCompany.value = result.company ?? '';
      // Workday: the company came from the address, not the page.
      el.jobCompanyNote.hidden = !result.companyFromAddress;
      el.jobRole.value = result.role ?? '';
      jobLink = result.link ?? null;
      el.jobFields.hidden = false;
      lastStatus = '';
    } else {
      lastStatus = '🔴 Couldn’t find the job on this page';
    }
  } catch (err) {
    // e.g. chrome:// pages and the Chrome Web Store, where extensions can't run
    lastStatus = `🔴 Can’t run on this page (${err.message})`;
  }
  showStatus(lastStatus);
}

// ---------- job mode: Save to the Google Sheet ----------

// Red message for each error code the Apps Script can answer with.
function sheetError(code, tab) {
  switch (code) {
    case 'wrong-secret': return 'the sheet refused the save (wrong secret word)';
    case 'secret-not-set': return 'the sheet’s script has no secret word set (Script Properties)';
    case 'tab-not-found': return `tab “${tab}” not found in the sheet`;
    case 'bad-input': return 'the sheet rejected the data (check the columns in settings)';
    case 'busy': return 'the sheet was busy with another save; try again';
    default: return 'the sheet’s script failed';
  }
}

function failSave(reason) {
  lastStatus = `🔴 Not saved: ${reason}`;
  showStatus(lastStatus);
  el.jobSave.disabled = false;
}

// Sends what's in the Company and Role fields (as edited) plus the job's link.
// Nothing is sent until Save is clicked. The profile side never sends anything.
async function saveJob() {
  const company = el.jobCompany.value.trim();
  const role = el.jobRole.value.trim();
  if (!company && !role) return failSave('company and role are both empty');

  const s = await loadSheetSettings();
  const missing = [
    !s.sheetUrl && 'Apps Script link',
    !s.sheetSecret && 'secret word',
    !s.sheetTab && 'tab name',
    !(s.colCompany && s.colRole && s.colLink) && 'columns',
  ].filter(Boolean);
  if (missing.length) return failSave(`settings missing: ${missing.join(', ')} (open settings)`);
  if (!jobLink || !/^https?:\/\//i.test(jobLink)) return failSave('this page’s address isn’t a web link');

  el.jobSave.disabled = true;
  showStatus('Saving…');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SAVE_TIMEOUT_MS);
  let response;
  try {
    // text/plain keeps it a simple request; the script reads the JSON from the body.
    response = await fetch(s.sheetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: s.sheetSecret,
        tab: s.sheetTab,
        companyColumn: s.colCompany,
        roleColumn: s.colRole,
        linkColumn: s.colLink,
        company,
        role,
        link: jobLink,
      }),
      signal: controller.signal,
      credentials: 'omit',
    });
  } catch {
    return failSave('no connection, or the sheet took too long to answer');
  } finally {
    clearTimeout(timer);
  }

  let answer = null;
  try {
    answer = await response.json();
  } catch {
    answer = null;
  }
  if (!answer || typeof answer !== 'object') {
    return failSave('the sheet’s script didn’t answer properly (check the link, and that the web app’s access is “Anyone”)');
  }
  if (!answer.ok) return failSave(sheetError(answer.error, s.sheetTab));

  lastStatus = `🟢 Saved (row ${answer.row})`;
  showStatus(lastStatus);
  setTimeout(() => {
    if (el.settingsView.hidden) window.close();
  }, CLOSE_AFTER_GREEN_MS);
}

// Profile mode (V1/V2): run the fill script in the current tab → show green or red.
async function runProfile() {
  const { paused, template, alsoConnect } = await loadSettings();
  if (paused) {
    showStatus('⏸ Paused');
    return;
  }
  if (!template.trim()) {
    lastStatus = `🔴 Not filled: ${redReason({ reason: 'no-template' })}`;
    showStatus(lastStatus);
    return;
  }

  showStatus('Filling…');
  let green = false;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const target = { tabId: tab.id };

    // fill.js says when it starts clicking, so the popup can show it.
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (sender.tab?.id === tab.id && message?.reachoutStatus === 'opening') {
        showStatus('⏳ Opening Connect…');
      }
    });

    // Load the lookups and the fill script, then run it. If the popup closes while
    // it runs, the steps still finish in the page; only this status is lost.
    await chrome.scripting.executeScript({ target, files: ['selectors.js', 'clean.js', 'fill.js'] });
    const [injection] = await chrome.scripting.executeScript({
      target,
      func: (input) => globalThis.ReachoutRun(input),
      args: [{ template, alsoConnect }],
    });
    const result = injection?.result;

    if (result?.ok) {
      const check = result.companySource === 'top card'
        ? ''
        : ` (company from ${result.companySource}, please check)`;
      lastStatus = `🟢 Filled: ${result.firstName} · ${result.company}${check}`;
      green = true;
    } else {
      lastStatus = `🔴 Not filled: ${redReason(result)}`;
    }
  } catch (err) {
    // e.g. chrome:// pages and the Chrome Web Store, where extensions can't run
    lastStatus = `🔴 Can’t run on this page (${err.message})`;
  }
  showStatus(lastStatus);

  // Green: close by itself so you can go straight to the note.
  // Red: stays open until you click away. Not closed if you opened settings meanwhile.
  if (green) {
    setTimeout(() => {
      if (el.settingsView.hidden) window.close();
    }, CLOSE_AFTER_GREEN_MS);
  }
}

async function showStatusView() {
  el.settingsView.hidden = true;
  el.statusView.hidden = false;
  if (mode === 'job') {
    showStatus(lastStatus ?? ''); // pause doesn't apply to job pages
    return;
  }
  const { paused } = await loadSettings();
  if (paused) showStatus('⏸ Paused');
  else showStatus(lastStatus ?? 'Not paused. Click the icon again to run.');
}

async function showSettingsView() {
  const { template, paused, alsoConnect } = await loadSettings();
  el.template.value = template;
  el.paused.checked = paused;
  el.alsoConnect.checked = alsoConnect;
  const sheet = await loadSheetSettings();
  el.sheetUrl.value = sheet.sheetUrl;
  el.sheetSecret.value = sheet.sheetSecret;
  el.sheetTab.value = sheet.sheetTab;
  el.colCompany.value = sheet.colCompany;
  el.colRole.value = sheet.colRole;
  el.colLink.value = sheet.colLink;
  setSheetNote('');
  setSaveNote('');
  el.statusView.hidden = true;
  el.settingsView.hidden = false;
  el.template.focus();
}

function setSaveNote(text, isError = false) {
  clearTimeout(saveNoteTimer);
  el.saveNote.textContent = text;
  el.saveNote.classList.toggle('error', isError);
}

async function saveTemplate() {
  try {
    // Stored exactly as typed: no trimming or other changes.
    await chrome.storage.sync.set({ template: el.template.value });
    setSaveNote('Saved');
    saveNoteTimer = setTimeout(() => setSaveNote(''), 1500);
  } catch (err) {
    setSaveNote(`Couldn’t save: ${err.message}`, true);
  }
}

function setSheetNote(text, isError = false) {
  el.sheetNote.textContent = text;
  el.sheetNote.classList.toggle('error', isError);
}

// Saves the Google Sheet settings to this computer only (chrome.storage.local).
// Columns must be letters (A–ZZZ) and all different. The link gets a light check:
// it's saved either way, with a warning if it doesn't look like a web app link.
async function saveSheetSettings() {
  const cols = [el.colCompany, el.colRole, el.colLink].map((input) => input.value.trim().toUpperCase());
  if (cols.some((c) => !/^[A-Z]{1,3}$/.test(c))) {
    setSheetNote('Columns must be letters, like B, C and E.', true);
    return;
  }
  if (new Set(cols).size !== 3) {
    setSheetNote('Company, role and link need different columns.', true);
    return;
  }

  const url = el.sheetUrl.value.trim();
  try {
    await chrome.storage.local.set({
      sheetUrl: url,
      sheetSecret: el.sheetSecret.value, // kept exactly as typed
      sheetTab: el.sheetTab.value.trim(),
      colCompany: cols[0],
      colRole: cols[1],
      colLink: cols[2],
    });
  } catch (err) {
    setSheetNote(`Couldn’t save: ${err.message}`, true);
    return;
  }
  [el.colCompany.value, el.colRole.value, el.colLink.value] = cols;
  el.sheetUrl.value = url;
  if (url && !WEB_APP_LINK.test(url)) {
    setSheetNote('Saved, but the link doesn’t look like a web app link (https://script.google.com/macros/s/…/exec).', true);
  } else {
    setSheetNote('Saved');
  }
}

// Switches save as soon as they're flipped.
async function saveSwitch(key, checkbox, name) {
  try {
    await chrome.storage.sync.set({ [key]: checkbox.checked });
  } catch (err) {
    setSaveNote(`Couldn’t save the ${name} setting: ${err.message}`, true);
  }
}

el.openSettings.addEventListener('click', showSettingsView);
el.back.addEventListener('click', showStatusView);
el.save.addEventListener('click', saveTemplate);
el.paused.addEventListener('change', () => saveSwitch('paused', el.paused, 'pause'));
el.alsoConnect.addEventListener('change', () => saveSwitch('alsoConnect', el.alsoConnect, '“Also connect?”'));
el.sheetSave.addEventListener('click', saveSheetSettings);
el.jobSave.addEventListener('click', saveJob);

run();
