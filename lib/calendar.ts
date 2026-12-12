import { DateTime } from "luxon";

export type CalendarEvent = { uid: string; title: string; start: DateTime; end: DateTime; url?: string; where?: string };

const stamp = (d: DateTime) => d.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
/** RFC 5545 text: escape backslashes, separators and line breaks. */
export const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const utf8Length = (ch: string) => {
  const c = ch.codePointAt(0) ?? 0;
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
};

/** RFC 5545 3.1: lines longer than 75 octets continue on the next line after one space. */
export function fold(line: string) {
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = utf8Length(ch);
    // The first line holds 75 octets; continuation lines hold 74 after their leading space.
    if (size + n > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** A calendar file (UTC times, so no time zone block) with one VEVENT per event. */
export function buildIcs(events: CalendarEvent[], now = DateTime.utc()) {
  const lines = events.flatMap((e) => [
    "BEGIN:VEVENT",
    `UID:${e.uid}@whimway.app`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(e.start)}`,
    `DTEND:${stamp(e.end)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.where ? [`LOCATION:${icsText(e.where)}`] : []),
    ...(e.url ? [`URL:${e.url}`, `DESCRIPTION:${icsText(`Directions: ${e.url}`)}`] : []),
    "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Whimway//Plans//EN", "CALSCALE:GREGORIAN", ...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
