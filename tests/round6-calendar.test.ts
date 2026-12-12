import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { buildIcs, fold } from "@/lib/calendar";

const octets = (s: string) => new TextEncoder().encode(s).length;
const at = (iso: string) => DateTime.fromISO(iso);

describe("calendar export", () => {
  it("folds long lines at 75 octets without splitting characters", () => {
    const line = `SUMMARY:${"Café Pamenar · ".repeat(12)}`;
    const folded = fold(line).split("\r\n");
    expect(folded.length).toBeGreaterThan(1);
    for (const part of folded) expect(octets(part)).toBeLessThanOrEqual(75);
    for (const part of folded.slice(1)) expect(part.startsWith(" ")).toBe(true);
    expect(folded.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });

  it("leaves short lines alone", () => {
    expect(fold("BEGIN:VEVENT")).toBe("BEGIN:VEVENT");
  });

  it("writes one event per stop with its place as the location", () => {
    const ics = buildIcs([
      { uid: "p1-0", title: "Café Pamenar · Saturday", start: at("2026-12-19T18:00:00-05:00"), end: at("2026-12-19T19:00:00-05:00"), url: "https://www.google.com/maps/search/?api=1&query=Cafe%20Pamenar&query_place_id=ChIJabcdefghijklmnopqrstuvwxyz", where: "Café Pamenar, 307 Augusta Ave, Toronto, ON" },
      { uid: "p1-1", title: "Bar Raval · Saturday", start: at("2026-12-19T19:15:00-05:00"), end: at("2026-12-19T21:00:00-05:00"), url: "https://maps.google.com/?q=Bar+Raval", where: "Bar Raval" },
    ]);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(unfolded).toContain("LOCATION:Café Pamenar\\, 307 Augusta Ave\\, Toronto\\, ON");
    expect(unfolded).toContain("LOCATION:Bar Raval\r\n");
    expect(unfolded).toContain("DTSTART:20261219T230000Z");
    for (const line of ics.split("\r\n")) expect(octets(line)).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes text and leaves out a missing location or link", () => {
    const ics = buildIcs([{ uid: "p2", title: "Saturday in Kensington, with dinner; then drinks", start: at("2026-12-19T18:00:00-05:00"), end: at("2026-12-19T22:00:00-05:00") }]).replace(/\r\n /g, "");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).not.toContain("LOCATION:");
    expect(ics).not.toContain("URL:");
    expect(ics).toContain("SUMMARY:Saturday in Kensington\\, with dinner\\; then drinks");
  });
});
