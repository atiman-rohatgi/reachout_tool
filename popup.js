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

function loadSettings() {
  return chrome.storage.sync.get(DEFAULTS);
}

function showStatus(text) {
  el.status.textContent = text;
}

async function showStatusView() {
  el.settingsView.hidden = true;
  el.statusView.hidden = false;
  const { paused } = await loadSettings();
  // Filling is added in M2–M3. For now the status view only reports the pause state.
  showStatus(paused ? '⏸ Paused' : 'Ready. Filling isn’t built yet.');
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

showStatusView();
