import { isBarLike, isOutdoor, vibeTypes } from "./planner-filters";
import type { PlanRequest } from "./schema";
import { vibes as allVibes, travelModes } from "./schema";

/**
 * Magic Edit: turns a free-text instruction into a *structured* itinerary operation.
 *
 * The output says exactly which stops are replaced, which are kept, and which
 * request constraints change. Only the replaced stops go back to the AI; kept
 * stops are temporarily locked so the planner must preserve them verbatim.
 * User-locked stops are never touched.
 */
export type EditStop = {
  placeId: string;
  locked: boolean;
  name: string;
  category: string;
  types: string[];
  priceHigh: number | null;
  travel: number;
  /** From the place's listing: false means no step-free entrance. */
  wheelchair?: boolean;
};
export type EditOp = {
  kind: "replace" | "remove" | "add" | "reorder" | "endBy" | "noop";
  /** For "endBy": finish by this minute of the day. */
  endBy?: number;
  /** Indices of stops to regenerate (replace) or drop (remove). */
  targets: number[];
  /** For "reorder": the new order, as indices into the current stops. */
  order?: number[];
  /** For "reorder": put this meal stop where the plan reaches about this minute of the day. */
  mealAt?: { index: number; minute: number };
  /** For "reorder": more or less time at one stop ("more time at the market"). */
  stretch?: { index: number; minutes: number };
  /** Kept stops the person named outright: they asked to change them, so they may. */
  unlock?: number[];
  /** Instruction passed to the selection model, describing what the new stops should be. */
  action: string;
  patch: Partial<
    Pick<
      PlanRequest,
      | "budget"
      | "mode"
      | "indoorOnly"
      | "duration"
      | "vibes"
      | "area"
      | "alcoholFree"
      | "companions"
      | "startTime"
      | "skipFood"
      | "dietary"
      | "accessibility"
    >
  >;
  /** One-line explanation shown to the user before/after applying. */
  summary: string;
};

const ordinals: [RegExp, (n: number) => number][] = [
  [/\b(first|1st|opening|stop (?:one|1))\b/, () => 0],
  [/\b(second|2nd|stop (?:two|2))\b/, () => 1],
  [/\b(third|3rd|stop (?:three|3))\b/, () => 2],
  [/\b(fourth|4th|stop (?:four|4))\b/, () => 3],
  [/\b(fifth|5th|stop (?:five|5))\b/, () => 4],
  [/\b(sixth|6th|stop (?:six|6))\b/, () => 5],
  [/\b(last|final|end|closing|last one)\b/, (n) => n - 1],
  [/\bmiddle\b/, (n) => Math.floor((n - 1) / 2)],
];
const categoryRefs: [RegExp, RegExp][] = [
  [
    // Dishes and cuisines point at the meal too: "ramen instead", "pizza instead of thai".
    /\b(dinner|lunch|brunch|restaurant|meal|food|eat|ramen|sushi|pizza|tacos?|burgers?|noodles|pho|dim sum|dumplings?|bbq|curry|thai|indian|italian|chinese|japanese|korean|mexican|vietnamese|greek|french|vegetarian|vegan|halal|steak|seafood)\b/,
    /restaurant|food|meal|diner|steak|sushi|pizza|ramen|bistro/,
  ],
  [
    /\b(drinks?|bar|cocktails?|pub|brewery|nightcap)\b/,
    /bar|pub|brewery|night_club|wine|cocktail|lounge/,
  ],
  [/\b(coffee|caf[eé]|tea)(?![a-z])/, /cafe|coffee|tea|bakery/],
  [
    /\b(dessert|ice cream|sweets?|treat)\b/,
    /dessert|ice_cream|bakery|chocolate|confectionery/,
  ],
  [/\b(museum|gallery|art)\b/, /museum|gallery|art/],
  [/\b(park|walk|outdoor\w*|garden)\b/, /park|garden|plaza|beach|hiking|trail/],
  [/\b(movie|cinema|film|show)\b/, /cinema|movie|theater|theatre/],
  [/\b(shop\w*|market|store)\b/, /shop|store|market|mall|book/],
  [
    /\b(activity|game|arcade|bowling)\b/,
    /bowling|arcade|amusement|game|escape|karaoke|activity/,
  ],
];

const fits = (s: EditStop, re: RegExp) =>
  re.test([s.category, ...s.types].join(" ").toLowerCase());

function referenced(text: string, stops: EditStop[]) {
  const hits = new Set<number>();
  for (const [re, at] of ordinals)
    if (re.test(text))
      hits.add(Math.max(0, Math.min(stops.length - 1, at(stops.length))));
  // "The last two", "the first two".
  const two = text.match(/\b(first|last)\s+(?:two|2)\b/);
  if (two && stops.length > 2)
    (two[1] === "first" ? [0, 1] : [stops.length - 2, stops.length - 1]).forEach((i) => hits.add(i));
  for (const [ref, types] of categoryRefs)
    for (const m of text.matchAll(new RegExp(ref.source, "g"))) {
      // "The market" is Kensington Market, not every place with "shop" in its type.
      const said = new RegExp(`\\b${m[1]}(?:e?s)?\\b`);
      const direct = stops.flatMap((s, i) =>
        said.test(`${s.name} ${s.category}`.toLowerCase()) ? [i] : [],
      );
      if (direct.length) direct.forEach((i) => hits.add(i));
      else stops.forEach((s, i) => fits(s, types) && hits.add(i));
    }
  // Names: "swap Bar Raval" / "not the aquarium"
  stops.forEach((s, i) => {
    const name = s.name.toLowerCase();
    const words = name.split(/\W+/).filter((w) => w.length > 4);
    if (text.includes(name) || words.some((w) => text.includes(w))) hits.add(i);
    // Initials: "the AGO" is the Art Gallery of Ontario.
    const initials = name
      .split(/\s+/)
      .filter((w) => w && !/^(of|the|and|&|de|la|at)$/.test(w))
      .map((w) => w[0])
      .join("");
    if (initials.length >= 3 && new RegExp(`\\b${initials}\\b`).test(text)) hits.add(i);
    // The kind of place, as the plan shows it: "thai", "aquariums", "rooftop".
    const kinds = s.category
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length > 3 && !GENERIC.has(w));
    if (kinds.some((w) => new RegExp(`\\b${w}(?:e?s)?\\b`).test(text))) hits.add(i);
  });
  return [...hits].sort((a, b) => a - b);
}

/** Words in a category that say nothing about which stop is meant. */
const GENERIC = new Set(["place", "spot", "restaurant", "shop", "store", "venue", "point", "interest", "establishment", "other"]);

/** "We'll drive", "let's take the subway", "we're walking": how they get between stops. */
const modeAsks: [RegExp, (typeof travelModes)[number], string][] = [
  [/\b(?:we'?ll|we will|i'?ll|i will|let'?s|we'?re|we are|we can|switch to|change to)\s+(?:be\s+)?driv\w*|\bdriving\b|\bby car\b|\b(?:we|i) (?:have|got|'ve got) a car\b|\btake the car\b|\b(?:uber|lyft|taxi|cab|rideshare)s?\b/, "DRIVE", "driving"],
  [/\b(?:transit|subway|ttc|streetcar|by bus|take the bus|by train|take the train|public transport\w*)\b/, "TRANSIT", "transit"],
  [/\b(?:on foot|walk(?:ing)? everywhere|(?:we'?ll|we will|let'?s|we'?re|we are|switch to|change to) walk\w*|no car|(?:we )?don'?t have a car)\b/, "WALK", "walking"],
];
function modeAsked(text: string) {
  return modeAsks.find(([re]) => re.test(text));
}

const KNOWN =
  /\b(add|remove|drop|skip|cut|swap|replace|change|switch|instead|different|new|another|more|less|cheaper|expensive|budget|free|indoors?|inside|rain|cold|walk\w*|closer|shorter|longer|earlier|later|first|last|start|end|before|after|move|keep|romantic|fun|quiet|calm|chill|lively|cozy|fancy|fancier|nice|dinner|lunch|brunch|breakfast|food|eat|drinks?|bar|coffee|dessert|ice cream|sweet|museum|gallery|park|movie|show|shop\w*|game|arcade|bowling|karaoke|sushi|pizza|tacos?|view|surprise|everything|stop|place|sober|alcohol|drink\w*|booze|bars|been|closed|ate|eaten|hungry|time|touristy|local|gems?|sooner|halal|vegetarian|vegan|kids?|kid[- ]?friendly|family)\b/;
/** Whether an instruction has anything in it to act on. */
function understood(text: string, stops: EditStop[]) {
  return (
    KNOWN.test(text) ||
    allVibes.some((v) => text.includes(v)) ||
    referenced(text, stops).length > 0 ||
    /\d{1,2}(:\d{2})?\s*(am|pm)/.test(text) ||
    /\$\s?\d|\b(push|shift|wheelchair|accessible|stairs|steps|stroller|mobility)\b/.test(text)
  );
}

/** Minutes from midnight in "dinner at 6:30", "move lunch to noon". */
function clock(text: string) {
  if (/\b(noon|midday)\b/.test(text)) return 12 * 60;
  const m = text.match(/\b(?:at|to|for|around|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (!m) return undefined;
  let h = Number(m[1]) % 12;
  if (m[3] === "pm" || (!m[3] && h < 8)) h += 12;
  return h * 60 + Number(m[2] ?? 0);
}

/**
 * Reordering requests: "X first", "X last", "move X to the start/end", "X before Y",
 * "swap the order", "dinner at 6:30" (moves the meal to about that time).
 */
function reorder(
  text: string,
  stops: EditStop[],
): { order: number[]; summary: string; mealAt?: { index: number; minute: number } } | undefined {
  const n = stops.length;
  if (n < 2) return undefined;
  const idx = [...Array(n).keys()];
  const moveTo = (i: number, to: number) => {
    const o = idx.filter((x) => x !== i);
    o.splice(to, 0, i);
    return o;
  };
  const label = (i: number) => stops[i].name;
  const subject = (phrase: string) => referenced(` ${phrase} `, stops)[0];
  const first = text.match(/\b(?:have |do |put |start with )?(?:the )?([a-z0-9 &'-]{3,40}?)\s+(?:first|at the (?:start|beginning))\b/);
  const last = text.match(/\b(?:have |do |put |end with )?(?:the )?([a-z0-9 &'-]{3,40}?)\s+(?:last|at the end)\b/);
  const move = text.match(/\bmove\s+(?:the )?(.+?)\s+to\s+(?:the\s+)?(start|beginning|front|first|end|last)\b/);
  const before = text.match(/\b(?:the )?([a-z0-9 &'-]{3,40}?)\s+before\s+(?:the )?([a-z0-9 &'-]{3,40})\b/);
  // "Start with lunch", "end with dessert".
  const ends = text.match(/\b(start|begin|kick off|open|end|finish|wrap up|close)\s+(?:it\s+|the (?:day|night|evening)\s+)?with\s+(?:the |a |an |some )?([a-z0-9 &'-]{3,40}?)(?:,|;|\.|\band\b|\bthen\b|\bplease\b|\s*$)/);
  if (ends && !/\b(add|swap|replace)\b/.test(text)) {
    const i = subject(ends[2]);
    const toStart = /start|begin|kick|open/.test(ends[1]);
    if (i !== undefined)
      return (toStart ? i === 0 : i === n - 1)
        ? { order: idx, summary: `${label(i)} is already ${toStart ? "first" : "last"}.` }
        : { order: moveTo(i, toStart ? 0 : n - 1), summary: `Putting ${label(i)} ${toStart ? "first" : "last"}; same places, new times.` };
  }
  if (move) {
    const i = subject(move[1]);
    if (i !== undefined) {
      const toStart = /start|beginning|front|first/.test(move[2]);
      return { order: moveTo(i, toStart ? 0 : n - 1), summary: `Moving ${label(i)} to the ${toStart ? "start" : "end"}; same places, new times.` };
    }
  }
  if (first && !/\b(add|swap|replace)\b/.test(text)) {
    const i = subject(first[1]);
    if (i !== undefined)
      return i === 0
        ? { order: idx, summary: `${label(i)} is already first.` }
        : { order: moveTo(i, 0), summary: `Putting ${label(i)} first; same places, new times.` };
  }
  if (last && !/\b(add|swap|replace)\b/.test(text)) {
    const i = subject(last[1]);
    if (i !== undefined && i !== n - 1)
      return { order: moveTo(i, n - 1), summary: `Putting ${label(i)} last; same places, new times.` };
  }
  if (before) {
    const a = subject(before[1]);
    const b = subject(before[2]);
    if (a !== undefined && b !== undefined && a > b) {
      const o = idx.filter((x) => x !== a);
      o.splice(o.indexOf(b), 0, a);
      return { order: o, summary: `Putting ${label(a)} before ${label(b)}; same places, new times.` };
    }
  }
  // "Swap the last two", "switch the first two": their order, unless they say what for.
  const pair = text.match(/\b(?:swap|switch|flip)\s+(?:the\s+)?(first|last)\s+(?:two|2)(?:\s+stops)?\b/);
  if (pair && !/\b(for|with)\b/.test(text) && n >= 2) {
    const a = pair[1] === "first" ? 0 : n - 2;
    const o = [...idx];
    [o[a], o[a + 1]] = [o[a + 1], o[a]];
    return { order: o, summary: `Swapping ${label(a)} and ${label(a + 1)}; same places, new times.` };
  }
  // "Make dinner earlier", "have the museum later": one place up or down the order.
  const nudge =
    text.match(/\b(?:make|have|do|move|put)\s+(?:the\s+)?([a-z0-9 &'-]{2,40}?)\s+(earlier|later|sooner)\b/) ??
    text.match(/\b(eat|dinner|lunch|brunch|food)\s+(earlier|later|sooner)\b/);
  if (nudge) {
    const i = subject(nudge[1]);
    if (i !== undefined) {
      const up = nudge[2] !== "later";
      if (up ? i === 0 : i === n - 1)
        return { order: idx, summary: `${label(i)} is already ${up ? "first" : "last"}.` };
      return {
        order: moveTo(i, up ? i - 1 : i + 1),
        summary: `Moving ${label(i)} ${up ? "earlier" : "later"}; same places, new times.`,
      };
    }
  }
  if (/\b(swap|switch|reverse|flip) the order\b/.test(text)) {
    const refs = referenced(text, stops);
    if (refs.length === 2) {
      const o = [...idx];
      [o[refs[0]], o[refs[1]]] = [o[refs[1]], o[refs[0]]];
      return { order: o, summary: `Swapping ${label(refs[0])} and ${label(refs[1])}.` };
    }
    return { order: [...idx].reverse(), summary: "Reversing the order; same places, new times." };
  }
  // "dinner at 6:30", "move lunch to noon": put the meal where the clock reaches about that time.
  const at = clock(text);
  const meal = text.match(/\b(dinner|lunch|brunch|breakfast)\b/);
  if (at !== undefined && meal) {
    // The meal for that time: not a brunch café for dinner, and not a stop they locked in.
    const i = stops.findIndex(
      (s) =>
        fits(s, categoryRefs[0][1]) &&
        !s.locked &&
        !(meal[1] === "dinner" && /brunch|breakfast|caf/.test(s.category.toLowerCase())),
    );
    if (i >= 0)
      return {
        order: idx,
        mealAt: { index: i, minute: at },
        summary: `Moving ${label(i)} to about ${String(Math.floor(at / 60) % 12 || 12)}:${String(at % 60).padStart(2, "0")} ${at >= 720 ? "PM" : "AM"}; same places.`,
      };
  }
  return undefined;
}

/** Outdoor by its name or kind even when the provider's type says "tourist attraction". */
function looksOutdoor(s: EditStop) {
  return /\b(park|garden|trail|alley|district|square|plaza|harbourfront|waterfront|beach|bluffs?|island|market street|ravine|patio)\b/i.test(`${s.name} ${s.category}`);
}

/** Parse "keep the first two" style instructions into kept indices. */
function kept(text: string, n: number) {
  const m = text.match(
    /\bkeep(?:ing)?\s+(?:the\s+)?(first|last)\s+(two|three|2|3|one|1)\b/,
  );
  if (!m) return undefined;
  const count = { one: 1, "1": 1, two: 2, "2": 2, three: 3, "3": 3 }[m[2]]!;
  return m[1] === "first"
    ? Array.from({ length: Math.min(count, n) }, (_, i) => i)
    : Array.from({ length: Math.min(count, n) }, (_, i) => n - 1 - i);
}

export function interpretEdit(
  instruction: string,
  stops: EditStop[],
  request: Pick<
    PlanRequest,
    "budget" | "mode" | "duration" | "vibes" | "area" | "indoorOnly"
  > &
    Partial<Pick<PlanRequest, "startTime" | "dietary" | "accessibility">>,
): EditOp {
  const op = interpret(instruction, stops, request);
  // Only stops this edit actually changes are unlocked.
  const unlock = (op.unlock ?? []).filter((i) => op.targets.includes(i));
  return { ...op, unlock };
}

function interpret(
  instruction: string,
  stops: EditStop[],
  request: Pick<
    PlanRequest,
    "budget" | "mode" | "duration" | "vibes" | "area" | "indoorOnly"
  > &
    Partial<Pick<PlanRequest, "startTime" | "dietary" | "accessibility">>,
): EditOp {
  const text = ` ${instruction.toLowerCase().replace(/[’']/g, "'")} `;
  const n = stops.length;
  // A kept stop the person names directly ("swap the third stop", "replace STACKT") is theirs
  // to change: naming it is the unlock.
  const named = new Set(
    referenced(text, stops).filter(
      (i) =>
        stops[i].locked &&
        (ordinals.some(([re]) => re.test(text)) ||
          text.includes(stops[i].name.toLowerCase())),
    ),
  );
  // "Don't change the restaurant", "keep the museum", "leave dinner alone": those stay.
  const spareRe =
    /\b(?:keep(?:ing)?|leave|don'?t (?:change|touch|swap|replace|move|remove|drop|lose)|do not (?:change|touch|swap|replace|move|remove|drop|lose))\b(.*?)(?:,|;|\.|\band\b|\bbut\b|\bthen\b|$)/g;
  const spared = new Set<number>();
  let spareText = text;
  for (const m of text.matchAll(spareRe)) {
    if (/^\s*(?:the\s+)?(?:first|last)\s+(?:two|three|2|3|one|1)\b/.test(m[1])) continue;
    const hit = referenced(` ${m[1]} `, stops);
    if (!hit.length) continue;
    hit.forEach((i) => spared.add(i));
    spareText = spareText.replace(m[0], " ");
  }
  if (spared.size && !understood(spareText, stops))
    return {
      kind: "noop",
      targets: [],
      action: "",
      patch: {},
      summary:
        "Nothing changes, then. To keep a stop through later edits, open it and choose “Lock it in”.",
    };
  const free = (indices: number[]) =>
    indices.filter(
      (i) =>
        i >= 0 &&
        i < n &&
        !spared.has(i) &&
        (!stops[i].locked || named.has(i)),
    );

  // "We'll drive": only how they travel changes; the stops stay.
  const mode = modeAsked(text);
  if (mode) {
    const rest = text
      .replace(mode[0], " ")
      .replace(/\b(?:switch|change|go|instead|rather|let'?s|we'?ll|we will|we'?re|please|can we|actually|now|to)\b/g, " ");
    if (!/\b(add|remove|drop|skip|cut|swap|replace|different|new|another|cheaper|budget|indoors?|inside|rain\w*|shorter|longer|earlier|later|first|last|before|after|move|dinner|lunch|brunch|dessert|drinks?|coffee|museum|park|movie|romantic|quiet|fun)\b/.test(rest)) {
      if (request.mode === mode[1])
        return {
          kind: "noop",
          targets: [],
          action: "",
          patch: {},
          summary: `The plan already times the trips between stops for ${mode[2]}.`,
        };
      return {
        kind: "reorder",
        targets: [],
        order: stops.map((_, i) => i),
        action: "",
        patch: { mode: mode[1] },
        summary: `Timing the trips between stops for ${mode[2]}; your stops stay the same.`,
      };
    }
  }

  // Nothing recognisable at all ("asdkjh qwe"): say so instead of guessing.
  if (!understood(text, stops))
    return {
      kind: "noop",
      targets: [],
      action: "",
      patch: {},
      summary:
        "I didn’t understand that. Try something like “swap dinner for sushi”, “make it cheaper” or “add dessert at the end”.",
    };

  // "Home by 4", "finish by 3:30": fit the plan inside that end time.
  const finish = text.match(/\b(?:home|back|done|finish(?:ed)?|end|wrap up|out)\s+(?:in [a-z ]+ )?(?:by|before|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (finish && !/\b(longer|later|extend)\b/.test(text)) {
    let h = Number(finish[1]) % 12;
    if (finish[3] === "pm" || (!finish[3] && h < 9)) h += 12;
    return {
      kind: "endBy",
      targets: [],
      endBy: h * 60 + Number(finish[2] ?? 0),
      action: "",
      patch: {},
      summary: `Fitting the plan to finish by ${finish[1]}${finish[2] ? `:${finish[2]}` : ""}${finish[3] ? ` ${finish[3].toUpperCase()}` : h >= 12 ? " PM" : " AM"}: shorter visits first, then dropping the last stop if needed.`,
    };
  }
  // "Start an hour later", "push it back 30 minutes", "start at 7": same stops, new start.
  const shift = text.match(
    /\b(?:start(?:ing)?|begin|leave|head out|push (?:it|everything|the (?:whole )?plan)(?: all)?|make (?:it|everything|the (?:whole )?plan)(?: all)?|move (?:it|everything|the (?:whole )?plan)(?: all)?|shift (?:it|everything))\s+(?:back\s+|up\s+)?(?:by\s+)?(an? hour and a half|half an hour|an? hour|\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?)|a bit|a little)?\s*(later|earlier|back|forward|up)\b/,
  );
  const startAt = text.match(/\b(?:start|begin|leave|head out)\s+(?:at|around|from)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b|\b(?:start|begin)\s+(?:at\s+)?(noon|midday)\b/);
  if ((shift || startAt) && request.startTime) {
    const [h0, m0] = request.startTime.split(":").map(Number);
    const now = h0 * 60 + m0;
    let to = now;
    if (startAt) {
      if (startAt[4]) to = 12 * 60;
      else {
        let h = Number(startAt[1]) % 12;
        if (startAt[3] === "pm" || (!startAt[3] && (h < 8 || (now >= 15 * 60 && h < 12)))) h += 12;
        to = h * 60 + Number(startAt[2] ?? 0);
      }
    } else if (shift) {
      const amount = shift[1] ?? "";
      const mins = /hour and a half/.test(amount)
        ? 90
        : /half an hour/.test(amount)
          ? 30
          : /^an? hour/.test(amount)
            ? 60
            : /\d/.test(amount)
              ? Math.round(parseFloat(amount) * (/h/.test(amount.replace(/^[\d.\s]+/, "")) ? 60 : 1))
              : 30;
      to = now + (/later|back/.test(shift[2]) ? mins : -mins);
    }
    to = Math.max(5 * 60, Math.min(23 * 60 + 30, Math.round(to / 5) * 5));
    const hhmm = `${String(Math.floor(to / 60)).padStart(2, "0")}:${String(to % 60).padStart(2, "0")}`;
    const said = `${Math.floor(to / 60) % 12 || 12}:${String(to % 60).padStart(2, "0")} ${to >= 720 ? "PM" : "AM"}`;
    if (to === now)
      return { kind: "noop", targets: [], action: "", patch: {}, summary: `The plan already starts at ${said}.` };
    return {
      kind: "reorder",
      targets: [],
      order: stops.map((_, i) => i),
      action: "",
      patch: { startTime: hhmm },
      summary: `Starting at ${said} instead; same stops, new times.`,
    };
  }
  // "More time at the market", "less time at the museum": change how long that stop is.
  const stretch =
    text.match(/\b(more|less|extra|longer|shorter)\s+(?:\d{2,3}\s*(?:minutes?|mins?)\s+|an? hour\s+)?(?:time\s+)?(?:at|in|for)\s+(?:the\s+)?([a-z0-9 &'-]{2,40}?)(?:,|;|\.|\band\b|\bplease\b|\s*$)/) ??
    text.match(/\bspend\s+(more|less)\s+time\s+(?:at|in)\s+(?:the\s+)?([a-z0-9 &'-]{2,40}?)(?:,|;|\.|\band\b|\bplease\b|\s*$)/);
  if (stretch) {
    const i = referenced(` ${stretch[2]} `, stops)[0];
    if (i !== undefined) {
      const more = /more|extra|longer/.test(stretch[1]);
      const amount = text.match(/\b(\d{2,3})\s*(?:minutes?|mins?)\b/)?.[1];
      const minutes = (more ? 1 : -1) * (amount ? Number(amount) : /\ban? hour\b/.test(text) ? 60 : 30);
      return {
        kind: "reorder",
        targets: [],
        order: stops.map((_, k) => k),
        stretch: { index: i, minutes },
        action: "",
        patch: more ? { duration: Math.min(720, request.duration + minutes) } : {},
        summary: `${more ? "More" : "Less"} time at ${stops[i].name} (about ${Math.abs(minutes)} minutes ${more ? "more" : "less"}); the other stops move to fit.`,
      };
    }
  }

  // "Make it longer", "go until 8pm", "fill the day": add a stop and the time for it.
  const until = text.match(/\b(?:until|till|til|to)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (/\b(longer|extend|more time|fill (?:the|our) (?:day|evening|afternoon)|keep going)\b/.test(text) || (until && /\b(go|last|stay|make|fill|keep)\b/.test(text))) {
    const extra = until ? undefined : 75;
    return {
      kind: "add",
      targets: [],
      action: `Add exactly one new stop that suits the plan${/adventur|fun|active/.test(text) ? ", something adventurous or active" : ""}. Keep every existing stop.`,
      patch: { duration: Math.min(720, request.duration + (extra ?? 120)) },
      summary: until ? `Adding a stop so the plan runs to about ${until[1]}${until[3] ? ` ${until[3].toUpperCase()}` : ""}; your stops stay.` : "Adding a stop and about an hour; your stops stay.",
    };
  }

  // Order: "brunch first", "move the museum to the end", "dinner at 6:30".
  const order = reorder(text, stops);
  if (order)
    return {
      kind: "reorder",
      targets: [],
      order: order.order,
      mealAt: order.mealAt,
      action: "",
      patch: {},
      summary: order.summary,
    };
  // Asking about a meal the plan doesn't have ("make dinner fancier", "dinner at 7"): add one.
  const meal = text.match(/\b(dinner|lunch|brunch|breakfast)\b/)?.[1];
  if (
    meal &&
    // A brunch place doesn't count as dinner.
    !stops.some(
      (s) =>
        fits(s, categoryRefs[0][1]) &&
        !(meal === "dinner" && /brunch|breakfast/.test(s.category.toLowerCase())),
    ) &&
    !/\b(remove|drop|skip|no|without)\b/.test(text) &&
    n < 8
  )
    return {
      kind: "add",
      targets: [],
      action: `Add exactly one new stop matching: ${meal} restaurant${/fanc|nice|special|upscale|romantic/.test(text) ? ", somewhere special" : ""}. Keep every existing stop.`,
      patch: { duration: Math.min(720, request.duration + 75) },
      summary: `There was no ${meal} in this plan, so I'm adding one; your other stops stay.`,
    };
  const all = free(stops.map((_, i) => i));
  const lockedNote = stops.some((s) => s.locked)
    ? " Locked stops stay put."
    : "";
  const names = (ix: number[]) => ix.map((i) => `stop ${i + 1}`).join(" & ");
  const patch: EditOp["patch"] = {};
  const newVibes = allVibes.filter(
    (v) =>
      new RegExp(`\\b${v}`).test(text) ||
      (v === "romantic" && /\bromance\b/.test(text)),
  );
  if (mode) patch.mode = mode[1];
  if (newVibes.length)
    patch.vibes = [...new Set([...newVibes, ...request.vibes])].slice(0, 4);

  // "We already ate", "not hungry": the meal goes, and no food from here on.
  if (/\b(not hungry|already ate|already eaten|(?:we'?ve|i'?ve|we have|i have) (?:just |already )?eaten|just ate|had (?:dinner|lunch|brunch|food) already|already had (?:dinner|lunch|brunch|food)|no food|skip (?:the )?food|full already|we'?re full)\b/.test(text)) {
    const meals = all.filter((i) => fits(stops[i], categoryRefs[0][1]));
    // "We already had lunch, add dessert": the meal becomes the dessert.
    const instead = text.match(/\badd\s+(?:a |an |some )?([a-z0-9 &'-]{3,40}?)(?:,|;|\.|\band\b|\bthen\b|\bplease\b|\s*$)/)?.[1]?.trim();
    if (instead && meals.length)
      return {
        kind: "replace",
        unlock: [...named],
        targets: meals,
        action: `They have already eaten. Replace with: ${instead}. Keep the other stops exactly.`,
        patch,
        summary: `Swapping ${names(meals)} for ${instead}, since you’ve eaten; the rest stays.${lockedNote}`,
      };
    if (!meals.length)
      return { kind: "noop", targets: [], action: "", patch: {}, summary: "There’s no meal in this plan, so nothing changes." };
    if (meals.length < n)
      return {
        kind: "remove",
        unlock: [...named],
        targets: meals,
        action: "",
        patch: { skipFood: true },
        summary: `Dropping ${names(meals)} since you’ve eaten; everything else stays.${lockedNote}`,
      };
  }
  // "Wheelchair friendly", "no stairs": swap stops listed without a step-free entrance.
  if (/\b(wheelchair|step[- ]free|accessible|accessibility|no stairs|no steps|can'?t (?:do|climb) (?:stairs|steps)|mobility|walker|stroller|pram)\b/.test(text) && !/\b(add|remove|drop|skip)\b/.test(text)) {
    const need = /stroller|pram/.test(text) ? "stroller access" : "wheelchair access";
    patch.accessibility = [request.accessibility, need].filter(Boolean).join(", ").slice(0, 300);
    const blocked = all.filter((i) => stops[i].wheelchair === false);
    if (!blocked.length)
      return {
        kind: "reorder",
        targets: [],
        order: stops.map((_, i) => i),
        action: "",
        patch,
        summary: `None of these stops is listed without a step-free entrance, so they stay. Later changes will keep to ${need}; it’s worth checking with each place before you go.`,
      };
    return {
      kind: "replace",
      unlock: [...named],
      targets: blocked,
      action: `Accessibility need: ${need}. Choose places with a step-free entrance, keeping the same mood.`,
      patch,
      summary: `Swapping ${names(blocked)}, which ${blocked.length > 1 ? "aren’t" : "isn’t"} listed as step-free; the rest stays.${lockedNote}`,
    };
  }

  // "We're vegan", "one of us is gluten-free": the meal changes to suit them.
  const diet = text.match(/\b(?:we'?re|i'?m|we are|i am|they'?re|they are|(?:he|she)'?s|someone'?s|someone is|one of us is|my \w+ is|we (?:eat|need)|need)\s+(?:all\s+|both\s+)?(vegan|vegetarian|veggie|gluten[- ]free|celiac|coeliac|halal|kosher|pescatarian|dairy[- ]free|nut[- ]free)\b/);
  if (diet && !/\b(add|remove|drop|skip)\b/.test(text)) {
    const need = diet[1].replace("veggie", "vegetarian").replace(/c(o)?eliac/, "gluten-free");
    const meals = all.filter((i) => fits(stops[i], /restaurant|food|meal|diner|steak|sushi|pizza|ramen|bistro|bakery|dessert|ice_cream/));
    patch.dietary = [request.dietary, need].filter(Boolean).join(", ").slice(0, 300);
    if (!meals.length)
      return { kind: "noop", targets: [], action: "", patch: {}, summary: "There’s no food in this plan, so nothing needs to change." };
    return {
      kind: "replace",
      unlock: [...named],
      targets: meals,
      action: `Dietary need: ${need}. Choose places with good ${need} options, keeping the same mood.`,
      patch,
      summary: `Swapping ${names(meals)} for places with good ${need} options; the rest stays.${lockedNote}`,
    };
  }

  // "No museum, add karaoke": that's a swap, not an extra stop.
  const swapOut = text.match(/\b(?:no|not|skip|drop|remove|instead of|rather than)\b(.*?)(?:,|;|\.|\band\b|\bthen\b|\bbut\b|$)/);
  const addWhat = text.match(/\badd\s+(?:a |an |some )?([a-z0-9 &'-]{3,40}?)(?:\s+instead)?(?:,|;|\.|\band\b|\bthen\b|\bplease\b|\s*$)/);
  if (swapOut && addWhat) {
    const out = free(referenced(` ${swapOut[1]} `, stops));
    if (out.length && out.length < n)
      return {
        kind: "replace",
        unlock: [...named],
        targets: out,
        action: `Replace with: ${addWhat[1].trim()}. Keep the other stops exactly.`,
        patch,
        summary: `Swapping ${names(out)} for ${addWhat[1].trim()}; the rest stays.${lockedNote}`,
      };
  }

  // 1. Removal: "drop the bar", "skip the last stop"
  if (/\b(remove|drop|skip|cut|lose|get rid of|delete)\b/.test(text)) {
    // Only what follows the verb, up to "and/then/,": "remove the dinner, end with dessert" keeps dessert.
    const clause = text.match(/\b(?:remove|drop|skip|cut|lose|get rid of|delete)\b(.*?)(?:,|;|\band\b|\bthen\b|\bbut\b|$)/)?.[1] ?? text;
    const targets = free(referenced(` ${clause} `, stops));
    if (targets.length && targets.length < n)
      return {
        kind: "remove",
        unlock: [...named],
        targets,
        action: "",
        patch: {},
        summary: `Removing ${names(targets)}; everything else stays.${lockedNote}`,
      };
  }

  // "More walking", "more time outside": add a walk rather than swap the park away.
  if (
    /\b(more walking|walk more|more (?:time )?outside|more fresh air|go for a walk|stretch (?:our|my) legs)\b/.test(text) &&
    !/\b(?:no|not|less|without|don'?t want(?: any)?)\s+more walking\b/.test(text) &&
    n < 8
  )
    return {
      kind: "add",
      targets: [],
      action: "Add exactly one new stop: a park, trail, waterfront or scenic street to walk. Keep every existing stop.",
      patch: { duration: Math.min(720, request.duration + 45) },
      summary: "Adding a walk; your current stops stay.",
    };

  // 2. Additions: "add dessert at the end", "one more stop"
  if (
    /\b(add|one more|another stop|extra stop|squeeze in|include)\b/.test(
      text,
    ) &&
    n < 8
  ) {
    const what = text
      .replace(
        /\b(add|please|can you|could you|one more|another|extra|squeeze in|include|stop|at the end|a|an)\b/g,
        " ",
      )
      .replace(/\s+/g, " ")
      .trim();
    return {
      kind: "add",
      targets: [],
      action: `Add exactly one new stop${what ? ` matching: ${what}` : ""}. Keep every existing stop.`,
      patch: { duration: Math.min(720, request.duration + 60) },
      summary: `Adding one stop${what ? ` (${what})` : ""} and an extra hour; your current stops stay.`,
    };
  }

  // 3. Explicit targeting: "replace dinner with ...", "keep the first two, change the last"
  const keep = kept(text, n);
  let targets = keep ? all.filter((i) => !keep.includes(i)) : [];
  const replaceClause = text.match(
    /\b(?:replace|swap|change|switch|instead of|different|new)\b(.*?)(?:\bwith\b|\bfor\b|$)/,
  );
  if (!targets.length && replaceClause)
    targets = free(referenced(replaceClause[1] || text, stops));
  // "No aquarium", "I don't like aquariums", "not feeling the bar": change that stop.
  const notThis = text.match(
    /\b(?:no|not|don'?t (?:like|want|love|do)|do not (?:like|want)|hate|not into|not feeling|not a fan of|bored of|sick of|tired of|over|(?:already )?been to|(?:we'?ve|i'?ve|we have|i have) (?:already )?(?:been to|done|seen|visited)|already (?:did|done|saw|seen|visited|went to))\b(.*?)(?:,|;|\.|\band\b|\bthen\b|\bbut\b|\binstead\b|\bplease\b|$)/,
  );
  if (!targets.length && !keep && notThis && !/^\s*(?:change|touch|swap|replace|remove|move|drop|lose)\b/.test(notThis[1])) {
    // "No more walking" is about the walking, not the park.
    const refs = free(referenced(` ${notThis[1].replace(/\bwalk\w*/g, " ")} `, stops));
    if (refs.length && refs.length < n) targets = refs;
  }
  // "The museum is closed", "Lee is booked up".
  const shut = text.match(/\b(?:the\s+)?([a-z0-9 &'-]{2,40}?)\s+(?:is|are|was|'s|looks|seems)\s+(?:closed|shut|full|booked(?: up)?|sold out|under construction|too busy|packed)\b/);
  if (!targets.length && !keep && shut) {
    const refs = free(referenced(` ${shut[1]} `, stops));
    if (refs.length && refs.length < n) targets = refs;
  }
  if (!targets.length && !keep) {
    const refs = free(referenced(text, stops));
    if (
      refs.length &&
      refs.length < n &&
      /\b(replace|swap|change|switch|instead|different|new|another|other)\b/.test(
        text,
      )
    )
      targets = refs;
  }
  const withWhat = text.match(/\bwith\s+(.+)$/)?.[1]?.trim();

  // "Make it kid friendly", "we're not drinking": no bar-led stops from here on.
  const forKids = /\b(kid[- ]?friendly|family[- ]friendly|child[- ]friendly|all[- ]ages|for (?:the )?kids|with (?:the |our |my )?kids|bringing (?:the )?kids|kids (?:are )?coming)\b/.test(text);
  const dry = /\b(sober|alcohol[- ]free|no alcohol|non[- ]?alcoholic|(?:not|don'?t|do not|won'?t be) drinking|(?:don'?t|do not) drink|no (?:bars?|pubs?|drinking|booze))\b/.test(text);
  if (forKids || dry) {
    patch.alcoholFree = true;
    if (forKids) patch.companions = "family";
    if (!targets.length) targets = all.filter((i) => isBarLike(stops[i]));
    if (!targets.length)
      return {
        kind: "noop",
        targets: [],
        action: "",
        patch: {},
        summary: forKids
          ? "None of these stops is a bar, so the plan already works with kids along."
          : "None of these stops is a bar, so the plan already works without drinking.",
      };
    return {
      kind: "replace",
      unlock: [...named],
      targets,
      action: `${forKids ? "Children are coming: choose places that welcome kids" : "No alcohol: choose places that aren't about drinking"}, keeping the same mood. User request: "${instruction.trim().slice(0, 200)}".`,
      patch,
      summary: `Swapping ${names(targets)} for ${forKids ? "something kid-friendly" : "somewhere that isn't a bar"}; the rest stays.${lockedNote}`,
    };
  }

  // "Less touristy", "hidden gems": swap the big attractions for local favourites.
  if (/\b(less touristy|not touristy|too touristy|touristy|more local|like a local|hidden gems?|off the beaten (?:path|track)|less (?:famous|mainstream|obvious))\b/.test(text)) {
    if (!targets.length)
      targets = all.filter((i) =>
        /tourist_attraction|aquarium|amusement|observation|landmark|zoo/.test(stops[i].types.join(" ")) ||
        /\b(tower|aquarium|landmark|attraction)\b/i.test(`${stops[i].name} ${stops[i].category}`),
      );
    if (!targets.length) targets = all.slice(-1);
    return {
      kind: "replace",
      unlock: [...named],
      targets,
      action: `Prefer local favourites and smaller independent places over famous tourist attractions. User request: "${instruction.trim().slice(0, 200)}".`,
      patch,
      summary: `Swapping ${names(targets)} for local favourites; the rest stays.${lockedNote}`,
    };
  }

  // 4. Global retunes
  const cap = text.match(/\b(?:under|below|less than|max(?:imum)?|no more than|at most|budget (?:is|of)|only (?:have|got))\s+\$?(\d{1,4})\b|\$(\d{1,4})\s*(?:max|or less|tops|each|a person|per person|pp|a head)\b/);
  const capped = cap ? Number(cap[1] ?? cap[2]) : undefined;
  if (capped !== undefined && capped >= request.budget && !targets.length)
    return { kind: "noop", targets: [], action: "", patch: {}, summary: `The plan already keeps to about $${request.budget} a person.` };
  if (
    capped !== undefined ||
    /\b(cheaper|less expensive|budget|save money|broke|cost less|too expensive|affordable|free)\b/.test(
      text,
    )
  ) {
    patch.budget = capped ?? Math.max(0, Math.round(request.budget * 0.6));
    if (!targets.length) {
      const paid = all
        .filter(
          (i) => stops[i].priceHigh === null || (stops[i].priceHigh ?? 0) > 0,
        )
        .sort(
          (a, b) => (stops[b].priceHigh ?? 999) - (stops[a].priceHigh ?? 999),
        );
      targets = paid.length
        ? paid.slice(0, Math.max(1, Math.ceil(paid.length / 2)))
        : [];
    }
    if (!targets.length)
      return {
        kind: "noop",
        targets: [],
        action: "",
        patch: {},
        summary: stops.some((st) => st.locked && (st.priceHigh ?? 1) > 0)
          ? "The stops that cost money are locked in. Tap one and choose “Let it change” to swap it for something cheaper."
          : "Every stop is already free, so there’s nothing cheaper to swap in.",
      };
    return {
      kind: "replace",
      unlock: [...named],
      targets,
      action: `Make it cheaper: choose free or lower-priced options${withWhat ? `, ideally ${withWhat}` : ""}. Prefer published low prices.`,
      patch,
      summary: `Swapping ${names(targets)} for lower-cost picks; per-person budget lowered to about $${patch.budget}.${lockedNote}`,
    };
  }
  if (/\b(indoors?|inside|rain\w*|weather|cold|snow\w*|storm)\b/.test(text)) {
    patch.indoorOnly = true;
    const outdoor = targets.length
      ? targets
      : all.filter((i) => isOutdoor(stops[i]) || looksOutdoor(stops[i]));
    // "Indoors, maybe a movie": the rest of the request still counts.
    const more = /\b(movie|cinema|museum|gallery|caf[eé]|coffee|lunch|dinner|dessert|game|arcade|bowling|show|until|longer|add)\b/.test(text);
    if (!outdoor.length && more) {
      return {
        kind: "replace",
        unlock: [...named],
        targets: all.slice(-1),
        action: `Indoors only. User request: "${instruction.trim().slice(0, 200)}". Replace only the unlocked stops; keep the others exactly.`,
        patch,
        summary: `Everything is already indoors; reworking ${names(all.slice(-1))} for what you asked.${lockedNote}`,
      };
    }
    if (!outdoor.length)
      return {
        kind: "noop",
        targets: [],
        action: "",
        patch: { indoorOnly: true },
        summary: "Every stop is already indoors, so you’re covered if it rains.",
      };
    return {
      kind: "replace",
      unlock: [...named],
      targets: outdoor,
      action:
        "The weather changed: replace with indoor venues that keep the same mood.",
      patch,
      summary: `Moving ${names(outdoor)} indoors; the rest stays.${lockedNote}`,
    };
  }
  if (
    /\b(less walking|reduce walking|walk less|too much walking|no more walking|not much walking|minimal walking|closer together|tired|shorter distances|less travel)\b/.test(
      text,
    )
  ) {
    const far = targets.length
      ? targets
      : all
          .filter((i) => i > 0)
          .sort((a, b) => stops[b].travel - stops[a].travel)
          .slice(0, 1);
    return {
      kind: "replace",
      unlock: [...named],
      targets: far.length ? far : all.slice(-1),
      action:
        "Less walking: choose a place very close to the neighbouring stops.",
      patch,
      summary: `Replacing ${names(far.length ? far : all.slice(-1))} with something closer to the other stops.${lockedNote}`,
    };
  }
  if (
    /\b(shorter|less time|wrap up earlier|end earlier|in a rush|quicker)\b/.test(
      text,
    ) &&
    all.length &&
    n > 1
  ) {
    // Drop the last thing that isn't a meal: shorter shouldn't mean hungry.
    const last =
      [...all].reverse().find((i) => !fits(stops[i], categoryRefs[0][1])) ??
      all.at(-1)!;
    return {
      kind: "remove",
      targets: [last],
      action: "",
      patch: {},
      summary: `Ending earlier by dropping ${names([last])}.${lockedNote}`,
    };
  }

  // 5. Vibe changes ("more romantic", "more adventurous") replace the stops that fit least.
  if (!targets.length && newVibes.length) {
    const re = new RegExp(newVibes.map((v) => vibeTypes[v].source).join("|"));
    const misfits = all.filter((i) => !fits(stops[i], re));
    targets = (misfits.length ? misfits : all).slice(
      0,
      Math.max(1, Math.ceil(all.length / 2)),
    );
  }
  if (!targets.length)
    targets =
      /\b(surprise|everything|all|whole|start over|totally different)\b/.test(
        text,
      )
        ? all
        : all.slice(-1);
  if (!targets.length)
    return {
      kind: "noop",
      targets: [],
      action: "",
      patch: {},
      summary: "Every stop is locked in. Open a stop and choose “Let it change” first.",
    };
  const vibeText = newVibes.length
    ? `Make it more ${newVibes.join(" and ")}. `
    : "";
  return {
    kind: "replace",
    unlock: [...named],
    targets,
    action: `${vibeText}User request: "${instruction.trim().slice(0, 200)}". Replace only the unlocked stops; keep the others exactly.`,
    patch,
    summary: `Reworking ${names(targets)}${withWhat ? ` → ${withWhat}` : newVibes.length ? ` to feel more ${newVibes.join(" & ")}` : ""}; keeping ${n - targets.length ? `the other ${n - targets.length}` : "your constraints"}.${lockedNote}`,
  };
}

/** The preview summary, rephrased for after the change has been applied. */
export function doneSummary(summary: string) {
  return summary
    .replace(/^Reworking/, "Reworked")
    .replace(/^Swapping/, "Swapped")
    .replace(/^Removing/, "Removed")
    .replace(/^Adding/, "Added")
    .replace(/^Moving/, "Moved")
    .replace(/^Replacing/, "Replaced")
    .replace(/^Ending earlier by dropping/, "Ended earlier by dropping")
    .replace(/; keeping /, "; kept ")
    .replace(/everything else stays/, "everything else stayed")
    .replace(/the rest stays/, "the rest stayed")
    .replace(/your current stops stay/, "your current stops stayed")
    .replace(/per-person budget lowered/, "per-person budget now");
}
