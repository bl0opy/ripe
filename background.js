import { searchMessages, getMessage, decodeBody } from './src/gmail.js';
import { createEvent, listCalendars } from './src/calendar.js';
import { saveTrials, loadTrials, markConfirmed } from './src/storage.js';
import { parseEmail } from './src/parser.js';

async function getToken(interactive) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(token);
      }
    });
  });
}

async function removeToken(token) {
  return new Promise((resolve) => {
    chrome.identity.removeCachedAuthToken({ token }, resolve);
  });
}

async function fetchWithAuth(url, options = {}) {
  const token = await getToken(false);
  const resp = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  if (resp.status === 401) {
    await removeToken(token);
    const fresh = await getToken(false);
    return fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${fresh}`, ...(options.headers || {}) },
    });
  }
  return resp;
}

async function scanInbox() {
  const token = await getToken(true);
  const raw = await searchMessages(fetchWithAuth);
  const trials = [];
  for (const msg of raw) {
    const full = await getMessage(fetchWithAuth, msg.id);
    const body = decodeBody(full.payload);
    const headers = full.payload.headers || [];
    const get = (name) => (headers.find((h) => h.name.toLowerCase() === name.toLowerCase()) || {}).value || '';
    const parsed = parseEmail({
      subject: get('Subject'),
      sender: get('From'),
      body,
      date: get('Date'),
    });
    if (parsed) {
      trials.push({ id: msg.id, ...parsed, confirmed: false, eventId: null });
    }
  }
  await saveTrials(trials);
  const count = trials.filter((t) => !t.confirmed).length;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#d4ff4f' });
  return trials;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'SCAN') {
    scanInbox()
      .then((trials) => sendResponse({ ok: true, trials }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'ADD_EVENT') {
    const { service, endDate, calendarId, daysBefore } = msg;
    getToken(false)
      .then((token) => createEvent(token, service, endDate, calendarId, daysBefore))
      .then((event) => sendResponse({ ok: true, event }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'LIST_CALENDARS') {
    getToken(false)
      .then((token) => listCalendars(token))
      .then((cals) => sendResponse({ ok: true, cals }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'MARK_CONFIRMED') {
    markConfirmed(msg.id, msg.eventId)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'LOAD_TRIALS') {
    loadTrials()
      .then((trials) => sendResponse({ ok: true, trials }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
