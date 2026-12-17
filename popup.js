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

const DEFAULTS = { template: '', paused: false, alsoConnect: true };
const CLOSE_AFTER_GREEN_MS = 1500;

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
  jobRole: document.getElementById('job-role'),
};

let saveNoteTimer = null;
let lastStatus = null; // last result shown, so Back doesn't run the script again
let mode = null; // 'profile' or 'job', decided by the page when the popup opens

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

// Job mode: read the company and role, show them as editable fields.
// No Save yet (M9). The link is worked out in the page and only logged there.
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
      el.jobRole.value = result.role ?? '';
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

run();
