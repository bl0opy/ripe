const BASE = 'https://www.googleapis.com/calendar/v3';

export async function listCalendars(token) {
  const resp = await fetch(`${BASE}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Calendar list failed: ${resp.status}`);
  const data = await resp.json();
  return (data.items || []).map((c) => ({ id: c.id, summary: c.summary, primary: !!c.primary }));
}

export async function createEvent(token, service, endDate, calendarId, daysBefore = 2) {
  const end = new Date(endDate + 'T00:00:00');
  const eventDate = new Date(end);
  eventDate.setDate(eventDate.getDate() - daysBefore);
  const dateStr = toDateString(eventDate);

  const body = {
    summary: `Cancel ${service} trial`,
    description: `Trial ends: ${endDate}`,
    start: { date: dateStr },
    end: { date: dateStr },
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 9 * 60 }],
    },
  };

  const resp = await fetch(`${BASE}/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Calendar event creation failed: ${resp.status} ${err}`);
  }
  return resp.json();
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
