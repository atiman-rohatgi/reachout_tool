// Popup: status view and settings view.
// Settings live in chrome.storage.sync:
//   template (string)  - saved exactly as typed, only when Save is clicked
//   paused   (boolean) - saved as soon as the switch is flipped

const DEFAULTS = { template: '', paused: false };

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
};

let saveNoteTimer = null;
let lastStatus = null; // last result shown, so Back doesn't run the script again

function loadSettings() {
  return chrome.storage.sync.get(DEFAULTS);
}

function showStatus(text) {
  el.status.textContent = text;
}

// Red messages for each reason fill.js can report.
const REASONS = {
  'no-name': 'couldn’t find the name',
  'no-company': 'couldn’t find the company',
};

// M2: read the name and company from the current tab and show them. No filling yet.
async function run() {
  const { paused } = await loadSettings();
  if (paused) {
    showStatus('⏸ Paused');
    return;
  }

  showStatus('Reading…');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['selectors.js', 'fill.js'],
    });
    const result = injection?.result;

    if (result?.ok) {
      const note = result.companySource === 'top card'
        ? ''
        : ` (company from ${result.companySource}, please check)`;
      lastStatus = `🟢 Found: ${result.firstName} · ${result.company}${note}`;
    } else {
      lastStatus = `🔴 Not found: ${REASONS[result?.reason] ?? 'something went wrong (see the tab’s console)'}`;
    }
  } catch (err) {
    // e.g. chrome:// pages and the Chrome Web Store, where extensions can't run
    lastStatus = `🔴 Can’t run on this page (${err.message})`;
  }
  showStatus(lastStatus);
}

async function showStatusView() {
  el.settingsView.hidden = true;
  el.statusView.hidden = false;
  const { paused } = await loadSettings();
  if (paused) showStatus('⏸ Paused');
  else showStatus(lastStatus ?? 'Not paused. Click the icon again to run.');
}

async function showSettingsView() {
  const { template, paused } = await loadSettings();
  el.template.value = template;
  el.paused.checked = paused;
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

async function savePaused() {
  try {
    await chrome.storage.sync.set({ paused: el.paused.checked });
  } catch (err) {
    setSaveNote(`Couldn’t save the pause setting: ${err.message}`, true);
  }
}

el.openSettings.addEventListener('click', showSettingsView);
el.back.addEventListener('click', showStatusView);
el.save.addEventListener('click', saveTemplate);
el.paused.addEventListener('change', savePaused);

run();
