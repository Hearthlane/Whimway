import { distance } from "./geo";
import type { Location, PlanRequest, Point } from "./schema";

/**
 * Launch-beta planning areas (Greater Toronto). Centres are public neighbourhood
 * reference points, not user locations. Adding a city = adding entries here with
 * its timezone and currency; nothing else in the planner is city-specific.
 */
export type Area = {
  key: string;
  name: string;
  city: string;
  center: Point;
  /** Words people use for this area in free text. */
  aliases: string[];
  timezone: string;
  currency: string;
};

const toronto = {
  city: "Toronto",
  timezone: "America/Toronto",
  currency: "CAD",
};
export const areas: Area[] = [
  {
    key: "downtown",
    name: "Downtown Toronto",
    center: { lat: 43.651, lng: -79.3815 },
    aliases: ["downtown", "toronto", "the core", "eaton", "dundas square"],
    ...toronto,
  },
  {
    key: "queen-west",
    name: "Queen West & Ossington",
    center: { lat: 43.6465, lng: -79.4197 },
    aliases: [
      "queen west",
      "ossington",
      "trinity bellwoods",
      "west queen west",
      "west end",
    ],
    ...toronto,
  },
  {
    key: "kensington",
    name: "Kensington & Chinatown",
    center: { lat: 43.6545, lng: -79.4005 },
    aliases: ["kensington", "chinatown", "spadina"],
    ...toronto,
  },
  {
    key: "distillery",
    name: "Distillery & St. Lawrence",
    center: { lat: 43.649, lng: -79.3645 },
    aliases: [
      "distillery",
      "st lawrence",
      "st. lawrence",
      "old town",
      "harbourfront",
      "waterfront",
    ],
    ...toronto,
  },
  {
    key: "yorkville",
    name: "Yorkville & the Annex",
    center: { lat: 43.6705, lng: -79.3935 },
    aliases: ["yorkville", "annex", "bloor"],
    ...toronto,
  },
  {
    key: "midtown",
    name: "Midtown (Yonge & Eglinton)",
    center: { lat: 43.7066, lng: -79.3984 },
    aliases: [
      "midtown",
      "yonge and eglinton",
      "yonge & eglinton",
      "yonge eglinton",
      "yonge-eglinton",
      "davisville",
      "summerhill",
    ],
    ...toronto,
  },
  {
    key: "leslieville",
    name: "Leslieville & Riverside",
    center: { lat: 43.662, lng: -79.34 },
    aliases: ["leslieville", "riverside", "east end", "danforth"],
    ...toronto,
  },
  {
    key: "beaches",
    name: "The Beaches",
    center: { lat: 43.6716, lng: -79.2964 },
    aliases: ["the beaches", "the beach neighbourhood", "woodbine beach", "kew gardens", "queen east"],
    ...toronto,
  },
  {
    key: "north-york",
    name: "North York Centre",
    center: { lat: 43.768, lng: -79.413 },
    aliases: ["north york", "yonge and sheppard", "finch"],
    ...toronto,
  },
  {
    key: "scarborough",
    name: "Scarborough",
    center: { lat: 43.7731, lng: -79.2578 },
    aliases: ["scarborough", "scarb", "bluffs"],
    ...toronto,
  },
  {
    key: "vaughan",
    name: "Vaughan",
    city: "Vaughan",
    center: { lat: 43.794, lng: -79.527 },
    aliases: ["vaughan", "woodbridge", "maple", "concord", "vmc"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "richmond-hill",
    name: "Richmond Hill",
    city: "Richmond Hill",
    center: { lat: 43.8828, lng: -79.4403 },
    aliases: ["richmond hill", "rich hill", "oak ridges"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "markham",
    name: "Markham & Unionville",
    city: "Markham",
    center: { lat: 43.868, lng: -79.313 },
    aliases: ["markham", "unionville", "pacific mall"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "union",
    name: "Union Station & Waterfront",
    city: "Toronto",
    center: { lat: 43.6453, lng: -79.3806 },
    aliases: ["union station", "union", "harbourfront", "waterfront", "cn tower", "financial district", "scotiabank arena", "south core"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "etobicoke",
    name: "Etobicoke",
    city: "Toronto",
    center: { lat: 43.6205, lng: -79.5132 },
    aliases: ["etobicoke", "humber bay", "sherway", "mimico", "the kingsway"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "mississauga",
    name: "Mississauga",
    city: "Mississauga",
    center: { lat: 43.589, lng: -79.6441 },
    aliases: ["mississauga", "square one", "port credit", "streetsville", "sauga"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "brampton",
    name: "Brampton",
    city: "Brampton",
    center: { lat: 43.6858, lng: -79.7599 },
    aliases: ["brampton", "bramalea"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
  {
    key: "oakville",
    name: "Oakville",
    city: "Oakville",
    center: { lat: 43.4675, lng: -79.6877 },
    aliases: ["oakville", "bronte", "burlington"],
    timezone: "America/Toronto",
    currency: "CAD",
  },
];
export const defaultArea = areas[0];

export function areaByKey(key?: string) {
  return areas.find((a) => a.key === key);
}

/** Longest alias match wins, so "north york" beats "york". */
export function findArea(text: string) {
  const lower = ` ${text.toLowerCase()} `;
  let best: { area: Area; length: number } | undefined;
  for (const area of areas)
    for (const alias of area.aliases)
      if (
        new RegExp(`[^a-z]${alias.replace(/[.]/g, "\\.")}[^a-z]`).test(lower) &&
        alias.length > (best?.length ?? 0)
      )
        best = { area, length: alias.length };
  return best?.area;
}

/** Where each area is named in the text, first mention first, one entry per area. */
function mentions(text: string) {
  const lower = ` ${text.toLowerCase()} `;
  const found: { area: Area; at: number; end: number }[] = [];
  for (const area of areas)
    for (const alias of area.aliases) {
      const m = new RegExp(`[^a-z]${alias.replace(/[.&]/g, "\\$&")}[^a-z]`).exec(lower);
      if (m) found.push({ area, at: m.index, end: m.index + m[0].length });
    }
  // A longer name wins where two overlap ("north york" over "york").
  found.sort((a, b) => a.at - b.at || b.end - a.end);
  const kept: typeof found = [];
  for (const f of found)
    if (!kept.some((k) => f.at < k.end && k.at < f.end || k.area.key === f.area.key))
      kept.push(f);
  return kept;
}

/**
 * "Halfway between Yonge and Eglinton and the Beaches": a meeting point in the middle of
 * the two areas named, so neither person travels much further than the other.
 */
export function findMidpoint(text: string): Area | undefined {
  const lower = text.toLowerCase();
  if (!/\b(?:halfway|half way|half-way|midway|meet in the middle|in the middle|middle ground|middle point|midpoint)\b/.test(lower))
    return undefined;
  const between = lower.match(/\bbetween\b([^.;!?]+)/);
  if (!between) return undefined;
  const [a, b] = mentions(between[1]);
  if (!a || !b) return undefined;
  return {
    key: `between-${a.area.key}-${b.area.key}`,
    name: `Halfway between ${a.area.name} and ${b.area.name}`,
    city: a.area.city,
    center: {
      lat: Math.round(((a.area.center.lat + b.area.center.lat) / 2) * 1e5) / 1e5,
      lng: Math.round(((a.area.center.lng + b.area.center.lng) / 2) * 1e5) / 1e5,
    },
    aliases: [],
    timezone: a.area.timezone,
    currency: a.area.currency,
  };
}

export function toLocation(area: Area): Location {
  return {
    name: area.name,
    center: area.center,
    timezone: area.timezone,
    currency: area.currency,
  };
}

/** Sensible exploration radius by travel mode, in metres. */
export function defaultRadius(mode: PlanRequest["mode"]) {
  return mode === "WALK" ? 2000 : mode === "TRANSIT" ? 6000 : 12000;
}

/** Nearest launch area to a point, or undefined if it is outside the GTA beta (> 25 km). */
export function nearestArea(point: Point) {
  let best: { area: Area; d: number } | undefined;
  for (const area of areas) {
    const d = distance(point, area.center);
    if (!best || d < best.d) best = { area, d };
  }
  return best && best.d <= 25000 ? best.area : undefined;
}
