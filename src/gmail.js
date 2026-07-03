const QUERY = 'subject:trial (ends OR expiring OR "will end" OR ending) newer_than:1y';
const BASE = 'https://www.googleapis.com/gmail/v1/users/me';

export async function searchMessages(fetchWithAuth) {
  const url = `${BASE}/messages?q=${encodeURIComponent(QUERY)}&maxResults=20`;
  const resp = await fetchWithAuth(url);
  if (!resp.ok) throw new Error(`Gmail search failed: ${resp.status}`);
  const data = await resp.json();
  return data.messages || [];
}

export async function getMessage(fetchWithAuth, id) {
  const url = `${BASE}/messages/${id}?format=full`;
  const resp = await fetchWithAuth(url);
  if (!resp.ok) throw new Error(`Gmail fetch failed: ${resp.status}`);
  return resp.json();
}

export function decodeBody(payload) {
  if (!payload) return '';

  // Single-part plain text
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return b64Decode(payload.body.data);
  }

  // Walk parts recursively, prefer text/plain
  if (payload.parts) {
    for (const part of payload.parts) {
      const result = decodeBody(part);
      if (result) return result;
    }
  }

  return '';
}

function b64Decode(data) {
  // Gmail uses base64url encoding
  const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
  } catch {
    return atob(base64);
  }
}
