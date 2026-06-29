import { getSettings, saveSettings } from '../src/storage.js';

const $ = (id) => document.getElementById(id);

const btnScan = $('btn-scan');
const authDot = $('auth-status');
const trialsList = $('trials-list');
const emptyState = $('empty-state');
const errorBanner = $('error-banner');
const daysBefore = $('days-before');
const calendarSelect = $('calendar-select');
const btnSaveSettings = $('btn-save-settings');

let settings = { daysBefore: 2, calendarId: null };

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.classList.remove('hidden');
}

function hideError() {
  errorBanner.classList.add('hidden');
}

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

function renderTrials(trials) {
  trialsList.innerHTML = '';
  const visible = trials.filter((t) => !t.confirmed);
  if (visible.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  for (const trial of visible) {
    const card = document.createElement('div');
    card.className = 'trial-card';
    card.dataset.id = trial.id;

    const info = document.createElement('div');
    info.className = 'trial-info';
    info.innerHTML = `
      <div class="trial-service">${escHtml(trial.service)}</div>
      <div class="trial-date">${trial.endDate ? `Ends ${trial.endDate}` : 'Date unknown'}</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'trial-actions';

    if (!trial.endDate) {
      const input = document.createElement('input');
      input.type = 'date';
      input.className = 'date-input';
      input.dataset.id = trial.id;
      actions.appendChild(input);
    }

    const btn = document.createElement('button');
    btn.className = 'btn-add';
    btn.textContent = 'Add to Calendar';
    btn.dataset.id = trial.id;
    btn.dataset.service = trial.service;
    btn.dataset.endDate = trial.endDate || '';
    btn.addEventListener('click', handleAdd);
    actions.appendChild(btn);

    card.appendChild(info);
    card.appendChild(actions);
    trialsList.appendChild(card);
  }
}

async function handleAdd(e) {
  const btn = e.currentTarget;
  const id = btn.dataset.id;
  let endDate = btn.dataset.endDate;

  if (!endDate) {
    const input = btn.parentElement.querySelector('input[type="date"]');
    endDate = input?.value;
    if (!endDate) {
      showError('Please pick a date first.');
      return;
    }
  }

  btn.disabled = true;
  btn.textContent = '…';
  hideError();

  const calId = settings.calendarId || 'primary';
  const resp = await send({
    type: 'ADD_EVENT',
    service: btn.dataset.service,
    endDate,
    calendarId: calId,
    daysBefore: settings.daysBefore,
  });

  if (!resp.ok) {
    showError(resp.error);
    btn.disabled = false;
    btn.textContent = 'Add to Calendar';
    return;
  }

  await send({ type: 'MARK_CONFIRMED', id, eventId: resp.event.id });

  const card = document.querySelector(`.trial-card[data-id="${id}"]`);
  if (card) {
    card.querySelector('.trial-actions').innerHTML = '<span class="check-mark">✓</span>';
  }
}

async function loadCalendars() {
  const resp = await send({ type: 'LIST_CALENDARS' });
  if (!resp?.ok) return;
  calendarSelect.innerHTML = '';
  for (const cal of resp.cals) {
    const opt = document.createElement('option');
    opt.value = cal.id;
    opt.textContent = cal.primary ? `${cal.summary} (primary)` : cal.summary;
    if (settings.calendarId === cal.id || (!settings.calendarId && cal.primary)) {
      opt.selected = true;
    }
    calendarSelect.appendChild(opt);
  }
}

btnScan.addEventListener('click', async () => {
  btnScan.disabled = true;
  btnScan.textContent = 'Scanning…';
  hideError();
  trialsList.innerHTML = '';
  emptyState.classList.add('hidden');

  const resp = await send({ type: 'SCAN' });
  btnScan.disabled = false;
  btnScan.textContent = 'Scan inbox';

  if (!resp?.ok) {
    showError(resp?.error || 'Unknown error');
    return;
  }

  authDot.classList.add('signed-in');
  authDot.title = 'Signed in';
  renderTrials(resp.trials);
});

btnSaveSettings.addEventListener('click', async () => {
  settings.daysBefore = parseInt(daysBefore.value, 10) || 2;
  settings.calendarId = calendarSelect.value || null;
  await saveSettings(settings);
  btnSaveSettings.textContent = 'Saved ✓';
  setTimeout(() => { btnSaveSettings.textContent = 'Save'; }, 1500);
});

async function init() {
  settings = await getSettings();
  daysBefore.value = settings.daysBefore ?? 2;

  const { trials } = await send({ type: 'LOAD_TRIALS' });
  if (trials?.length) {
    authDot.classList.add('signed-in');
    authDot.title = 'Signed in';
    renderTrials(trials);
  } else {
    emptyState.classList.remove('hidden');
  }

  await loadCalendars();
}

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

init();
