import type { CalendarData, ContactData } from '../types/scan';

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
