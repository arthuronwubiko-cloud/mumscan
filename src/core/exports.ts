import type { CalendarData, ContactData, ScanRecord } from '../types/scan';

function escapeVCard(value: string): string {
  return value.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
}

export function buildVCard(contact: ContactData): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVCard(contact.name)}`, `N:${escapeVCard(contact.name)};;;`];
  if (contact.organization) lines.push(`ORG:${escapeVCard(contact.organization)}`);
  if (contact.phone) lines.push(`TEL:${contact.phone}`);
  if (contact.email) lines.push(`EMAIL:${contact.email}`);
  if (contact.url) lines.push(`URL:${contact.url}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

/** Returns raw vCard text when the scan already is one, otherwise rebuilds it from parsed fields. */
export function vcardForDownload(rawValue: string, contact: ContactData): string {
  return /^BEGIN:VCARD/i.test(rawValue.trim()) ? rawValue.trim() : buildVCard(contact);
}

function escapeIcs(value: string): string {
  return value.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
}

export function buildIcs(event: CalendarData): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MumScan//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now()}@mumscan`,
    `SUMMARY:${escapeIcs(event.title)}`,
  ];
  if (event.start) lines.push(`DTSTART:${event.start}`);
  if (event.end) lines.push(`DTEND:${event.end}`);
  if (event.location) lines.push(`LOCATION:${escapeIcs(event.location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

export function icsForDownload(rawValue: string, event: CalendarData): string {
  return /^BEGIN:VCALENDAR/i.test(rawValue.trim()) ? rawValue.trim() : buildIcs(event);
}

export function safeFileName(base: string, ext: string): string {
  const clean = base.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `${clean || 'mumscan'}.${ext}`;
}

/** Formats a UTC/local ICS timestamp (YYYYMMDDTHHMMSS) for a future day at 09:00. */
function formatReminderDate(daysFromNow: number): string {
  const d = new Date(Date.now() + Math.max(1, daysFromNow) * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T090000`;
}

export function buildProductReminderIcs(
  productName: string,
  daysFromNow = 7,
  note?: string,
): string {
  const start = formatReminderDate(daysFromNow);
  const title = `Check / Return: ${productName}`;
  return buildIcs({
    title,
    start,
    location: note ? note.slice(0, 120) : 'MumScan Reminder',
  });
}

/** Groups scanned items by rawValue/title into a Markdown shopping-list checklist. */
export function buildBatchShoppingList(records: ScanRecord[]): string {
  if (records.length === 0) return '# Shopping List\n\nNo items yet.\n';
  const counts = new Map<string, { title: string; note?: string; count: number }>();
  for (const rec of records) {
    const key = rec.rawValue;
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
      if (!prev.note && rec.note) prev.note = rec.note;
    } else {
      counts.set(key, { title: rec.parsed.title || rec.rawValue, note: rec.note, count: 1 });
    }
  }
  const lines = ['# MumScan Shopping List', ''];
  for (const item of counts.values()) {
    const qty = item.count > 1 ? ` (×${item.count})` : '';
    const notePart = item.note ? ` — ${item.note}` : '';
    lines.push(`- [ ] ${item.title}${qty}${notePart}`);
  }
  return `${lines.join('\n')}\n`;
}
