# ripe — Chrome Extension Plan

## Context
MV3 Chrome extension that detects free trial emails in Gmail, parses the trial end date, and creates a Google Calendar cancellation reminder. v1 shortcut: manual "Scan inbox" button (no real-time push). Vanilla JS, no bundler.

---

## Example email formats

Three common body patterns found in trial emails:

| Pattern type | Example sentence |
|---|---|
| Relative countdown | `"Your Pro trial ends in 3 days"` |
| Absolute datetime | `"your free trial will end on December 22, 2025 10:42 PM ET"` |
| Absolute date + weekday | `"The free trial ends on Wednesday, August 13, 2025"` |

**Gmail query for extension:**
```
subject:trial (ends OR expiring OR "will end" OR ending) newer_than:1y
```

**Calendars:** Fetched dynamically at runtime via `GET /calendar/v3/users/me/calendarList`. User picks their preferred calendar in settings; defaults to the primary calendar.

---

## File structure

```
ripe/
├── manifest.json
├── background.js           # service worker — token + API calls
├── popup/
│   ├── popup.html
│   ├── popup.js
│   └── popup.css
├── src/
│   ├── gmail.js            # Gmail API helpers (search, fetch, decode)
│   ├── calendar.js         # GCal event creation
│   ├── parser.js           # regex extraction of service + dates
│   └── storage.js          # chrome.storage.local wrapper
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Build order

### 1. OAuth + manifest scaffold
- `manifest.json` MV3: permissions `identity`, `storage`, `alarms`; `host_permissions: ["https://www.googleapis.com/*"]`; `oauth2` block; background service_worker; popup action.
- `background.js`: `getToken(interactive)` wraps `chrome.identity.getAuthToken`. On 401: `removeCachedAuthToken` then retry once.

### 2. Gmail query + body fetch (`src/gmail.js`)
- `searchMessages(token)` — Gmail API search with above query
- `getMessage(token, id)` — fetch full message
- `decodeBody(payload)` — walks `payload.parts`, finds `text/plain`, base64url-decodes
- Returns `[{ id, subject, sender, date, body }]`

### 3. Email parser (`src/parser.js`)
`parseEmail({ subject, sender, body, date })` → `{ service, endDate } | null`

**Regex patterns (priority order):**
```js
// A — absolute datetime: "will end on December 22, 2025 10:42 PM ET"
/will end on\s+([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i

// B — absolute date + weekday: "ends on Wednesday, August 13, 2025"
/ends on\s+(?:\w+,\s+)?([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i

// C — relative days: "trial ends in 3 days" → emailDate + N days
/(?:trial|your trial) ends in (\d+) days?/i

// D — generic duration: "14-day free trial" → emailDate + N days
/(\d+)[- ]day (?:free )?trial/i

// E — cancel before: "cancel before March 1, 2026"
/cancel (?:before|by)\s+([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i
```

**Service name from sender domain (strip subdomains + TLD, title-case):**
```js
const SERVICE_MAP = {
  'anthropic.com': 'Claude Pro',
  'trello.com': 'Trello',
  'output.com': 'Output',
  'netflix.com': 'Netflix',
  'spotify.com': 'Spotify',
  'adobe.com': 'Adobe',
  'apple.com': 'Apple',
  'amazon.com': 'Amazon',
  'hulu.com': 'Hulu',
  'disneyplus.com': 'Disney+',
  'youtube.com': 'YouTube',
  'canva.com': 'Canva',
  'notion.so': 'Notion',
  'figma.com': 'Figma',
};
```
If no date pattern matches → return `{ service, endDate: null }` (popup shows date input).

### 4. Calendar event creation (`src/calendar.js`)
`createEvent(token, service, endDate, calendarId, daysBefore)`
- `POST /calendar/v3/calendars/{calendarId}/events`
- All-day event on `endDate - daysBefore` days
- Title: `"Cancel ${service} trial"`
- Description: `"Trial ends: ${endDate}"`
- Reminder: popup at 9am

### 5. Storage (`src/storage.js`)
`chrome.storage.local` wrapper. Schema per trial:
```js
{ id, service, endDate, emailDate, confirmed, eventId }
```
Methods: `saveTrials(arr)`, `loadTrials()`, `markConfirmed(id, eventId)`, `deleteTrials()`

### 6. Popup UI (`popup/`)
- Top bar: "Scan inbox" button + sign-in indicator
- Trial cards: service name, end date, "Add to Calendar" button (or date input if `endDate === null`)
- Settings (collapsed): days-before (default 2), calendar picker
- After scan: badge shows unconfirmed count via `chrome.action.setBadgeText`
- "Add to Calendar" → message to background → on success, swap to green checkmark

**Visual style:** `#0e0e0e` bg, `#d4ff4f` acid green accent, monospace, tight cards.

---

## OAuth setup (do this before testing)
1. Google Cloud Console → new project → enable Gmail API + Google Calendar API
2. Create OAuth 2.0 client → type: **Chrome Extension** → paste Extension ID from `chrome://extensions`
3. Add `client_id` to `manifest.json` `oauth2.client_id`
4. OAuth consent screen: add scopes `gmail.readonly` + `calendar.events`

---

## Verification
1. Load unpacked in `chrome://extensions` → select `ripe/`
2. Click extension → sign in → authorize
3. Click "Scan inbox" → Claude Pro, Output, Trello cards should appear
4. Click "Add to Calendar" → verify event in Google Calendar on correct date
5. Badge count reflects unconfirmed trials
6. Change days-before in settings → create event → confirm new date
