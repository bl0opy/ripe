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

// Pattern order matters — most specific first
const DATE_PATTERNS = [
  // A: "will end on December 22, 2025"
  { re: /will end on\s+([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i, relative: false },
  // B: "ends on Wednesday, August 13, 2025"
  { re: /ends on\s+(?:\w+,\s+)?([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i, relative: false },
  // E: "cancel before March 1, 2026"
  { re: /cancel (?:before|by)\s+([A-Z][a-z]+ \d{1,2},?\s+\d{4})/i, relative: false },
  // C: "trial ends in 3 days"
  { re: /(?:trial|your trial) ends in (\d+) days?/i, relative: true },
  // D: "14-day free trial"
  { re: /(\d+)[- ]day (?:free )?trial/i, relative: true },
];

function extractDomain(sender) {
  const match = sender.match(/@([\w.-]+)/);
  if (!match) return null;
  return match[1].toLowerCase();
}

function domainToService(domain) {
  if (!domain) return null;
  if (SERVICE_MAP[domain]) return SERVICE_MAP[domain];
  // Try stripping one subdomain level
  const parts = domain.split('.');
  if (parts.length > 2) {
    const root = parts.slice(-2).join('.');
    if (SERVICE_MAP[root]) return SERVICE_MAP[root];
  }
  // Fallback: strip TLD, title-case the second-level domain
  const sld = domain.split('.').slice(-2, -1)[0] || '';
  return sld.charAt(0).toUpperCase() + sld.slice(1);
}

function parseDate(str) {
  // Normalize "December 22 2025" (no comma) → add comma
  const normalized = str.replace(/(\w+ \d{1,2})\s+(\d{4})/, '$1, $2');
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return null;
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function toDateString(date) {
  // YYYY-MM-DD in local time
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseEmail({ subject, sender, body, date }) {
  const domain = extractDomain(sender);
  const service = domainToService(domain);
  const emailDate = date ? new Date(date) : new Date();
  const text = `${subject}\n${body}`;

  for (const { re, relative } of DATE_PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    if (relative) {
      const days = parseInt(m[1], 10);
      return { service, endDate: toDateString(addDays(emailDate, days)) };
    }
    const parsed = parseDate(m[1]);
    if (parsed) {
      return { service, endDate: toDateString(parsed) };
    }
  }

  // No date found — caller shows manual date input
  return { service, endDate: null };
}
