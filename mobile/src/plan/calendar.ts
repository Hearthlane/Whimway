import { DateTime } from "luxon";
import { buildIcs } from "@shared/calendar";
import { endOf, startOf } from "@shared/today";
import type { PlanEntry } from "@/lib/store";

/** One calendar event per stop when the plan has stop times, else one event for the outing. */
export function planToIcs(id: string, entry: PlanEntry, link?: string) {
  return buildIcs(
    entry.meta.brief?.length
      ? entry.meta.brief.map((b, i) => ({
          uid: `${id}-${i}`,
          title: `${b.name} · ${entry.meta.title}`,
          start: DateTime.fromISO(b.at),
          end: DateTime.fromISO(b.until),
          url: b.mapsUrl,
          where: [b.name, b.address].filter(Boolean).join(", "),
        }))
      : [{ uid: id, title: entry.meta.title, start: startOf(entry), end: endOf(entry), url: link, where: entry.meta.area }],
  );
}
