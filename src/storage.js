function get(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function set(items) {
  return new Promise((resolve) => chrome.storage.local.set(items, resolve));
}

export async function saveTrials(trials) {
  await set({ trials });
}

export async function loadTrials() {
  const { trials = [] } = await get('trials');
  return trials;
}

export async function markConfirmed(id, eventId) {
  const trials = await loadTrials();
  const updated = trials.map((t) =>
    t.id === id ? { ...t, confirmed: true, eventId } : t
  );
  await saveTrials(updated);
}

export async function deleteTrials() {
  await set({ trials: [] });
}

export async function getSettings() {
  const { settings = { daysBefore: 2, calendarId: null } } = await get('settings');
  return settings;
}

export async function saveSettings(settings) {
  await set({ settings });
}
