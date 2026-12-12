import { DateTime } from "luxon";
import {
  areaByKey,
  defaultArea,
  defaultRadius,
  findArea,
  findMidpoint,
  toLocation,
  type Area,
} from "./areas";
import { sunriseMinutes, sunsetMinutes } from "./arc";
import type { TasteProfile } from "./profile";
import { PlanRequest, type Vibe, type interests } from "./schema";

/**
 * Deterministic natural-language → constraint interpreter.
 *
 * Runs instantly on device and server with zero AI cost. The LLM still reads the
 * full prompt when selecting venues; this layer only extracts hard, checkable
 * constraints (who, when, budget, transport, area) so they can be shown back as
 * editable chips — the user always sees and controls what was understood.
 */
type Interest = (typeof interests)[number];
export type Draft = {
  companions?: PlanRequest["companions"];
  participants?: number;
  vibes: Vibe[];
  interests: Interest[];
  date?: string;
  startTime?: string;
  duration?: number;
  budget?: { amount: number; basis: "person" | "total" };
  budgetLevel?: "low" | "high";
  mode?: PlanRequest["mode"];
  radius?: number;
  indoorOnly?: boolean;
  area?: Area;
  occasion?: "birthday" | "anniversary" | "first date";
  /** How long or when to finish was said outright. */
  fixedLength?: boolean;
  /** How full it should feel, when the words say ("calm", "no rush", "pack it in"). */
  pace?: PlanRequest["pace"];
  /** Said it should cost nothing ("free things to do"): a hard limit, not a mood. */
  free?: boolean;
  /** "Not food", "we already ate": plan no meal stops. */
  skipFood?: boolean;
  /** Said they don't drink or don't want bars ("sober", "no bars", "halal"). */
  alcoholFree?: boolean;
  /** Food needs stated in the words ("vegetarian", "halal"), passed to the planner. */
  dietary?: string[];
  /** Access needs stated in the words ("can't walk far", "wheelchair"). */
  access?: string[];
};

/** Words that mean "no alcohol-led places": checked in prompts, onboarding notes and people notes. */
export const ALCOHOL_FREE_WORDS =
  /\b(sober|alcohol[- ]free|no alcohol|non[- ]?alcoholic|(?:don'?t|do not|doesn'?t|does not|not|never) drink(?:ing)?|no (?:bars?|pubs?|clubs?|drinking|booze|drinks)|not into (?:bars|drinking)|dry (?:night|date|january)|halal|teetotal\w*)\b/;
const DIET_WORDS: [string, RegExp][] = [
  ["halal", /\bhalal\b/],
  ["kosher", /\bkosher\b/],
  ["vegan", /\bvegan\b/],
  ["vegetarian", /\b(vegetarian|veggie)\b/],
  ["gluten-free", /\b(gluten[- ]free|celiac|coeliac)\b/],
  ["nut allergy", /\b(nut|peanut) allerg\w*\b/],
  ["dairy-free", /\b(dairy[- ]free|lactose)\b/],
];

const numberWords: Record<string, number> = {
  a: 1,
  one: 1,
  two: 2,
  couple: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  few: 3,
};
const num = (s: string) => numberWords[s] ?? Number(s);
const NUM =
  "(\\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|few|couple)";

const vibeWords: [Vibe, RegExp][] = [
  [
    "romantic",
    /\b(romantic|romance|date night|anniversary|intimate|cute date|valentine)(?![a-z])/,
  ],
  [
    "adventurous",
    /\b(adventur\w*|thrill\w*|exciting|daring|active|spontaneous)(?![a-z])/,
  ],
  ["cozy", /\b(cozy|cosy|rainy|snug|warm up|hygge)(?![a-z])/],
  ["cinematic", /\b(cinematic|movie|film|aesthetic|main character)(?![a-z])/],
  [
    "chill",
    /\b(chill|relax\w*|low[- ]key|lazy|calm|laid[- ]back|quiet|somewhere we can talk|not too loud|(?:hates?|no|not|nothing|don't like|dont like|avoid) (?:too |really |super )?loud|slow(?:[- ]paced)?|no rush|easy[- ]going|take it easy|gentle|study spot|place to study|somewhere to study|studying|get (?:some )?work done|laptop[- ]friendly|work from (?:a |the )?(?:caf[eé]|coffee shop))(?![a-z])/,
  ],
  [
    "lively",
    /\b(lively|party|buzzing|energetic|night out|dancing|turn up|bachelorette|bachelor|stag|hen do|girls'? night|guys'? night|boys'? night)(?![a-z])/,
  ],
  [
    "artsy",
    /\b(arts?|artsy|arty|museums?|gallery|galleries|creative|culture)(?![a-z])/,
  ],
  ["foodie", /\b(foodie|food tour|tasting|eat our way)(?![a-z])/],
  [
    "outdoorsy",
    /\b(outdoor\w*|nature|hike|hiking|trail|waterfront|beach|picnic|sunset)(?![a-z])/,
  ],
  [
    "playful",
    /\b(games?|arcade|bowling|mini[- ]?golf|karaoke|escape room|playful|silly|axe throwing|fun)(?![a-z])/,
  ],
];
const interestWords: [Interest, RegExp][] = [
  [
    "Food & drinks",
    /\b(dinner|lunch|brunch|breakfast|food|foodie|eat|eats|caf[eé]s?|coffee|dessert|ice cream|drinks?|cocktails?|restaurant|bakery|bakeries|pastry|pastries|croissants?|donuts?|doughnuts?|baked goods|hot chocolate|hot cocoa|bite|ramen|sushi|pizza|tacos?|pho|dim sum|burgers?|noodles|dumplings?|bbq|barbecue|wings|poutine|shawarma|bubble tea|boba|gelato|sweets|treats)(?![a-z])/,
  ],
  [
    "Shopping",
    /\b(shop\w*|thrift\w*|market|boutique|vintage|mall|anime|manga|comics?|comic books?|cosplay|k-?pop|record (?:stores?|shops?)|vinyl|nerdy|geeky)(?![a-z])/,
  ],
  [
    "Interactive fun",
    /\b(games?|arcade|bowling|mini[- ]?golf|karaoke|escape room|axe throwing|activity|activities|adventur\w*|playful|fun|active|climbing|bouldering|skating|trampolines?|go[- ]?karts?|karting|laser tag|nerdy|geeky|board games?|board game caf[eé]s?)(?![a-z])/,
  ],
  [
    "Outdoors",
    /\b(outdoor\w*|park|nature|hike|hiking|trail|waterfront|beach|picnic|garden|sunset|a (?:long |nice |little |short |good )?walk|go for a walk|stroll\w*|walk around|views?|scenic|lookouts?|skyline|dogs?|puppy|puppies|pups?|(?:christmas|holiday|festive) lights|light (?:show|festival)|christmas market|holiday market|winter village|skating rink|outdoor skating)(?![a-z])/,
  ],
  [
    "Arts & culture",
    /\b(arts?|artsy|museums?|gallery|galleries|culture|theatre|theater|history|cinema|movies?|films?|cinematic|a show|shows|concerts?|comedy|stand-up|a play|musicals?|ballet|opera|gigs?|classics|must[- ]sees?|sights|sightseeing|landmarks?|iconic|touristy|tourist|first time (?:in|visiting)|visiting toronto|(?:just|recently) moved (?:here|to)|new (?:to|in) (?:town|toronto|the city)|what should i see|(?:visiting )?from out of town|show (?:them|her|him|me|us) (?:around|toronto|the city)|tourists?)(?![a-z])/,
  ],
  [
    "Relaxation",
    /\b(relax\w*|spa|chill|cozy|cosy|calm|tea|quiet|read|reading|books?|bookstores?|bookshops?|library)(?![a-z])/,
  ],
  [
    "Nightlife",
    /\b(bar|bars|drinks|cocktails?|club|nightlife|late night|night out|live music|jazz|party|bachelorette|bachelor party|stag do|hen do|girls'? night out|guys'? night out)(?![a-z])/,
  ],
  ["Family", /\b(family|kids|children|parents)(?![a-z])/],
  [
    "Hidden gems",
    /\b(hidden gems?|off the beaten|underrated|local secrets?|unusual|unique|quirky)(?![a-z])/,
  ],
  ["Surprise me", /\b(surprise)(?![a-z])/],
];

function roundUp(dt: DateTime, minutes = 30): DateTime {
  const m = Math.ceil((dt.minute + dt.second / 60) / minutes) * minutes;
  return dt.startOf("hour").plus({ minutes: m });
}

function parseClock(text: string) {
  // "1 to 6pm", "1-6pm": the first number takes the second's am/pm (or am if it would be later).
  const range = text.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(?:to|-|–|until|till)\s*(\d{1,2})(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)/,
  );
  if (
    range &&
    !/^\s*(am|pm)/.test(
      text.slice(
        (range.index ?? 0) +
          range[1].length +
          (range[2] ? range[2].length + 1 : 0),
      ),
    )
  ) {
    const startH = Number(range[1]) % 12;
    const endH = Number(range[3]) % 12;
    const pm = range[4].startsWith("p");
    const h = pm && startH <= endH ? startH + 12 : startH;
    return { h, min: Number(range[2] ?? 0) };
  }
  if (
    /\b(?:at|around|by|from)?\s*(?:12\s*)?(noon|midday)\b/.test(text) &&
    !/\bafter(?:noon)?\s/.test(
      text.match(/\b\w+\s+(?:noon|midday)\b/)?.[0] ?? "",
    )
  )
    return { h: 12, min: 0 };
  const m = text.match(
    /\b(?:at|around|by|from)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/,
  );
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3].startsWith("p")) h += 12;
    const min = Number(m[2] ?? 0);
    if (h < 24 && min < 60) return { h, min };
  }
  const h24 = text.match(/\b(?:at|around|from)\s+([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (h24) return { h: Number(h24[1]), min: Number(h24[2]) };
  // "Tomorrow at 2", "around 7": a bare hour. Outings rarely start before 8 am, so 1 to 7
  // is afternoon or evening; 8 to 11 is evening when the words say so.
  const bare = text.match(
    /\b(?:at|around|for|from|starting|start at|after)\s+(\d{1,2})(?![\d:])(?!\s*(?:people|persons?|friends|of us|guys|kids|adults|hours?|hrs?|h\b|min|minutes?|stops?|places?|\$|%|or more|-|to\b|and\b))/,
  );
  if (bare && /\b(?:at|around|from|starting|start at|after)\s/.test(bare[0])) {
    const h = Number(bare[1]);
    if (h >= 1 && h <= 12) {
      // "After 9" is nearly always the evening, unless they said morning.
      const evening =
        /\b(night|evening|tonight|dinner|drinks)\b/.test(text) ||
        (/^after\s/.test(bare[0]) && !/\b(morning|breakfast|brunch)\b/.test(text));
      return { h: h === 12 ? 12 : h <= 7 || evening ? h + 12 : h, min: 0 };
    }
  }
  return undefined;
}

/** Holidays people plan around by name, with the date they fall on. */
const HOLIDAYS: { words: RegExp; month: number; day: number; evening?: boolean }[] = [
  { words: /\bnew ?years? ?eve\b|\bnye\b/, month: 12, day: 31, evening: true },
  { words: /\bnew ?years?(?: day)?\b/, month: 1, day: 1 },
  { words: /\bvalentines?(?: day)?\b/, month: 2, day: 14 },
  { words: /\bchristmas eve\b|\bxmas eve\b/, month: 12, day: 24 },
  {
    words: /\b(?:christmas|xmas)(?: day)?\b(?! (?:lights?|markets?|trees?|village|shopping|light show|movies?|party|parties|cookies))/,
    month: 12,
    day: 25,
  },
  { words: /\bboxing day\b/, month: 12, day: 26 },
  { words: /\bhalloween\b/, month: 10, day: 31, evening: true },
  { words: /\bcanada day\b/, month: 7, day: 1 },
];
function holidayIn(text: string) {
  const clean = text.replace(/[’']/g, "");
  return HOLIDAYS.find((h) => h.words.test(clean));
}

export function interpret(input: string, now: DateTime): Draft {
  const text = ` ${input.toLowerCase().replace(/[’']/g, "'")} `;
  const draft: Draft = { vibes: [], interests: [] };

  // Who
  if (
    /\b(girlfriend|boyfriend|gf|bf|partner|wife|husband|fianc[eé]e?|spouse|date night|my date|anniversary|bae)\b/.test(
      text,
    )
  ) {
    draft.companions = "partner";
    draft.participants = 2;
  }
  const friends = text.match(
    new RegExp(
      `\\b${NUM}\\s+(?:of (my|his|her|their|our)\\s+)?(?:friends|buddies|pals|mates|roommates|coworkers|co-workers|colleagues|teammates|people from work)`,
    ),
  );
  if (friends && friends[2] && friends[2] !== "my" && friends[2] !== "our") {
    // "My son and 4 of his friends": the child, their friends and you.
    draft.companions = "family";
    draft.participants = Math.min(20, num(friends[1]) + 2);
  } else if (friends) {
    draft.companions = "friends";
    draft.participants = Math.min(20, num(friends[1]) + 1);
  } else if (
    /\b(friends|the boys|the girls|the gang|crew|squad|buddies|roommates|coworkers|co-workers|colleagues|teammates|people from work)\b/.test(
      text,
    )
  ) {
    draft.companions = "friends";
    draft.participants ??= 4;
  }
  // "For 6", "a group of 10", "party of six". Not "for a couple hours" or "for 3 hours".
  const group =
    text.match(new RegExp(`\\b(?:group|party|table|crowd|bunch) of\\s+(?:about\\s+|around\\s+)?${NUM}\\b`)) ??
    text.match(
      /\b(?:for)\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)(?:\s+(?:people|of us|adults|persons|guests))?\b(?!\s*(?:hours?|hrs?|h\b|minutes?|mins?|pm|am|o'?clock|bucks|dollars|each|a person|per|:\d|\$|\s*-?\s*ish))/,
    ) ??
    text.match(new RegExp(`\\b${NUM}\\s+(?:of us|people|adults|guests)\\b`));
  if (group && num(group[1]) >= 1)
    draft.participants = Math.min(20, num(group[1]));
  // "Girls' night", "boys' night": a few friends.
  if (
    /\b(girls'?|guys'?|boys'?|ladies'?|lads'?) (?:night|day|trip)(?: out)?\b/.test(text) &&
    (!draft.companions || draft.companions === "partner")
  ) {
    draft.companions = "friends";
    if (!draft.participants || draft.participants <= 2) draft.participants = 4;
  }
  // A double date is four people; "8 girls" or "6 guys" counts them.
  if (/\bdouble date\b/.test(text)) {
    draft.companions = "friends";
    draft.participants = 4;
  }
  const crowd = text.match(
    new RegExp(`\\b${NUM}\\s+(?:girls|guys|ladies|women|men|dudes|boys|lads|gals)\\b`),
  );
  if (crowd && !friends && num(crowd[1]) >= 2) {
    draft.companions = "friends";
    draft.participants = Math.min(20, num(crowd[1]));
  }
  // "Study spot", "somewhere to get work done": just you, at a quiet table.
  if (
    /\b(study spot|place to study|somewhere to study|study session|studying|get (?:some )?work done|laptop[- ]friendly|work from (?:a |the )?(?:caf[eé]|coffee shop)|remote work)\b/.test(text) &&
    !draft.companions
  ) {
    draft.companions = "solo";
    draft.participants = 1;
  }
  // "5 fourteen year olds", "6 teens": a group of kids; under 13 brings an adult along.
  const youngWords = "(?:\\d{1,2}|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)";
  const youngGroup = text.match(
    new RegExp(`\\b${NUM}\\s+(?:(${youngWords})[- ]?(?:year[- ]olds?|yr[- ]olds?|yo)|(teens|teenagers|tweens))\\b`),
  );
  if (youngGroup && num(youngGroup[1]) >= 2) {
    const ageWords: Record<string, number> = { five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17 };
    const age = youngGroup[3] ? 14 : Number(youngGroup[2]) || ageWords[youngGroup[2]] || 10;
    draft.companions = age < 13 ? "family" : "friends";
    draft.participants = Math.min(20, num(youngGroup[1]) + (age < 13 ? 1 : 0));
  }
  // "Just me and my roommate" names someone else, so it isn't a solo outing.
  if (
    (/\b(solo|by myself|alone|just me|me time|on my own|treat myself|for myself)\b/.test(text) ||
      // "I just moved here" with nobody else named: one newcomer finding their feet.
      (/\bi(?:'ve| have)? (?:just |recently )?moved (?:here|to)\b/.test(text) &&
        !/\b(we|us|our|my (?:wife|husband|partner|girlfriend|boyfriend|family|kids))\b/.test(text)) ||
      // "A walk with my dog" and nobody else.
      (/\b(?:with|and) my (?:dog|pup|puppy|doggo)\b/.test(text) &&
        !/\b(we|us|our|friends?|partner|wife|husband|girlfriend|boyfriend|family|kids|mom|dad)\b/.test(text))) &&
    !/\b(?:just )?me and (?:my|a|the)\b/.test(text)
  ) {
    draft.companions = "solo";
    draft.participants = 1;
  }
  if (
    /\b(roommates?|room mates?|coworkers?|co-workers?|colleagues?|buddy|bestie|best friend|(?:my|a|one) (?:friend|mate|pal)|(?:my|a) close friend|teammates?|my team|our team|the team|work team|team (?:outing|building|lunch|dinner|event|social)|work (?:outing|event|party|friends|crew|social))\b/.test(
      text,
    ) &&
    !draft.companions
  ) {
    draft.companions = "friends";
    draft.participants ??= 2;
  }
  // Kids or family make it a family outing, even with a partner along ("my wife and 2 kids").
  if (
    /\b(family|kids|children|toddlers?|baby|babies|infant|newborn|stroller|my parents|my mom|my mum|my dad|grandparents?|grandma|grandpa|(?:little |big |younger |older )?(?:brother|sister|siblings?)|my (?:son|daughter|nephew|niece|cousins?)|my (?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[- ](?:year|yr|month)[- ]old)\b/.test(
      text,
    ) &&
    (!draft.companions || draft.companions === "partner")
  ) {
    const adults = /\b(wife|husband|partner|spouse)\b/.test(text) ? 2 : 1;
    draft.companions = "family";
    // "Kids" with no number: assume two of them.
    if (/\b(kids|children)\b/.test(text) && (draft.participants ?? 0) <= adults)
      draft.participants = adults + 2;
  }
  // "My parents": the two of them and you.
  if (/\bmy (?:parents|grandparents)\b/.test(text) && draft.companions === "family")
    draft.participants ??= 3;
  // Children or teenagers along: leave out bars, unless they said it's adults only.
  if (
    /\b(kids?|children|child|toddlers?|baby|babies|infants?|teens?|teenagers?|teenage|grandkids|tweens?|(?:[1-9]|1[0-7])[- ]?(?:year[- ]olds?|yr[- ]olds?|yo)|(?:they'?re|he'?s|she'?s) (?:[1-9]|1[0-7]))\b/.test(
      text,
    ) &&
    !/\b(?:no|without) (?:the )?kids\b|\b(?:kid|child)[- ]free\b|\badults? only\b/.test(
      text,
    )
  )
    draft.alcoholFree = true;
  // One child or parent named ("my 15 year old daughter"): the two of you.
  const kids = text.match(
    new RegExp(`\\b${NUM}\\s+(?:kids|children|grandkids|grandchildren)\\b`),
  );
  if (
    /\bmy (?:\d{1,2}[- ]year[- ]old |teenage |little |big |younger |older )?(daughter|son|kid|child|mom|mum|dad|mother|father|grandson|granddaughter|brother|sister|nephew|niece|cousin|grandma|grandpa|grandmother|grandfather)\b|\bmy (?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[- ](?:year|yr|month)[- ]old\b(?! (?:twins|kids|children))|\bmy (?:toddler|baby|little one|newborn|infant)\b/.test(
      text,
    )
  ) {
    draft.companions = "family";
    draft.participants ??= 2;
  }
  // "2 adults and 3 kids": everyone counts.
  const adultsSaid = text.match(new RegExp(`\\b${NUM}\\s+adults?\\b`));
  if (kids && adultsSaid)
    draft.participants = Math.min(20, num(adultsSaid[1]) + num(kids[1]));
  else if (kids && draft.companions === "family" && !group)
    draft.participants = Math.min(
      20,
      num(kids[1]) +
        (/\b(wife|husband|partner|daughter|son|spouse)\b/.test(text) ? 2 : 1),
    );

  // No meals: "not food", "we already ate".
  if (
    /\b(?:not|no|without|skip(?: the)?) (?:food|eating|meals?|restaurants?)\b|\balready (?:ate|eaten|had (?:dinner|lunch|food))\b|\b(?:we|i)(?:'ve| have) (?:already )?eaten\b|\bnot hungry\b|\bnothing to eat\b|\bafter (?:dinner|we eat)\b/.test(
      text,
    )
  )
    draft.skipFood = true;

  // Occasion
  if (/\bbirthday|bday\b/.test(text)) draft.occasion = "birthday";
  if (/\banniversary\b/.test(text)) draft.occasion = "anniversary";
  if (
    /\b(first date|1st date|second date|someone new|blind date|tinder|hinge|bumble)\b/.test(
      text,
    )
  ) {
    draft.occasion = "first date";
    draft.companions = "partner";
    draft.participants = 2;
  }
  // "A cosy Saturday evening date", "date ideas", "on a date": an outing for two.
  // Not a calendar date: "pick a date", "the date of the show", "save the date".
  if (
    !draft.companions &&
    (/\b(?:an?|our|on a|for a|for our)\s+(?:[a-z']+\s+){0,3}date\b(?!\s+(?:of|range|format|picker|field|and time|for (?:the|my|our)))/.test(
      text,
    ) ||
      /\bdate (?:ideas?|spots?|plans?|tonight|today|tomorrow|this|on|night out)\b/.test(text) ||
      /^\s*date\b/.test(text)) &&
    !/\b(?:pick|choose|set|save|change|move|any|another|a new|the) (?:a |the )?(?:good |new |different )?date\b/.test(text) &&
    !/\b(?:up to|out of) date\b/.test(text)
  ) {
    draft.companions = "partner";
    draft.participants = 2;
  }

  // Needs
  if (ALCOHOL_FREE_WORDS.test(text)) draft.alcoholFree = true;
  const access = [
    /\b(wheelchair|wheel chair|mobility scooter)\b/.test(text)
      ? "wheelchair access"
      : "",
    /\b(can'?t|cannot|can not|doesn'?t|does not|don'?t) walk (?:far|much|long)|\bshort walks?\b|\bcane\b|\bwalker\b|\bbad knees?\b|\bno stairs\b|\bstep[- ]free\b/.test(
      text,
    )
      ? "short walks, step-free"
      : "",
    /\b(stroller|pram|buggy)\b/.test(text) ? "stroller friendly" : "",
  ].filter(Boolean);
  if (access.length) draft.access = access;
  const diets = DIET_WORDS.filter(([, re]) => re.test(text)).map(([d]) => d);
  if (diets.length) draft.dietary = diets;

  // Budget
  const money = text.match(
    /(?:\$\s?(\d{1,5})|\b(\d{1,5})\s?(?:dollars|bucks|cad)\b)([^.,;!?]{0,24})/,
  );
  // "under 25 each", "max 40pp", "no more than 30 a person": a number with a limit word is a budget.
  const capped = money
    ? null
    : text.match(
        /\b(?:under|below|less than|max(?:imum)?|up to|no more than|at most|budget(?: of| is)?)\s+\$?(\d{1,4})(?=pp\b|\b)(?!\s*(?:am|pm|hours?|hrs?|min|km|people|of us|friends|years?))([^.,;!?]{0,24})/,
      );
  if (money || capped) {
    const amount = Number(money ? (money[1] ?? money[2]) : capped![1]);
    const after = (money ? money[3] : capped![2]) ?? "";
    const perPerson =
      /\b(each|per person|pp|a head|per head|apiece|\/person|\/pp|per)\b|\/\s?(person|pp|head)/.test(
        after,
      );
    const total =
      /\b(total|together|combined|for (?:both|us|all|the two)|all in|altogether)\b/.test(
        after,
      );
    // "I have $20" with nobody else named is one person's own money.
    const mine =
      !draft.participants &&
      (!draft.companions || draft.companions === "solo") &&
      /\b(?:i (?:only )?(?:have|got)|i've (?:only )?got|i can (?:only )?spend|my budget)\b/.test(
        text,
      ) &&
      !/\b(?:we|us|our)\b/.test(text);
    const people =
      draft.companions === "solo" || mine ? 1 : (draft.participants ?? 2);
    draft.budget = {
      amount,
      // Couples usually think in totals; groups usually think per person.
      basis:
        perPerson || people === 1
          ? "person"
          : total
            ? "total"
            : people <= 2
              ? "total"
              : "person",
    };
  } else if (FREE_WORDS.test(text)) {
    draft.free = true;
  } else if (
    /\b(cheap|broke|budget[- ]friendly|on a (?:tight |small |strict )?budget|low[- ]cost|inexpensive|affordable|(?:nothing|not) (?:too |that |very |super )?(?:expensive|pricey|spendy)|frugal|nothing fancy|not (?:too |that |very )?fancy|no frills|no-frills|casual)\b/.test(
      text,
    )
  ) {
    draft.budgetLevel = "low";
  } else if (
    /\b(splurge|fancy|treat (?:her|him|them|ourselves|myself)|luxur\w*|bougie|upscale|high[- ]end|money(?:'?s| is)? (?:isn'?t |is not |not |no )?(?:an )?(?:issue|object|problem)|spare no expense|(?:price|cost|money) (?:doesn'?t|does not) matter|somewhere (?:really )?special|no budget|whatever it costs|go all out|all out)\b/.test(
      text,
    )
  ) {
    draft.budgetLevel = "high";
  }

  if (RELAXED_WORDS.test(text)) draft.pace = "relaxed";
  else if (PACKED_WORDS.test(text)) draft.pace = "packed";

  // When
  const zone = now.zoneName ?? "America/Toronto";
  const local = now.setZone(zone);
  let day: DateTime | undefined;
  let partOfDay:
    | "sunrise"
    | "morning"
    | "brunch"
    | "day"
    | "afternoon"
    | "lateLunch"
    | "afterWork"
    | "evening"
    | "late"
    | undefined;
  if (/\b(tonight|this evening)\b/.test(text)) {
    day = local;
    partOfDay = "evening";
  } else if (/\btoday\b|\bright now\b|\bnow\b/.test(text)) day = local;
  else if (/\btomorrow\b/.test(text)) day = local.plus({ days: 1 });
  const weekdays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  const wd = text.match(
    /\b(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b/,
  );
  if (!day && wd) {
    const target =
      weekdays.findIndex((w) => w.startsWith(wd[1].slice(0, 3))) + 1;
    const next = /\bnext\s+\w*day\b/.test(text);
    let delta = (target - local.weekday + 7) % 7;
    if (next && delta === 0) delta = 7;
    day = local.plus({ days: delta });
  }
  if (!day && /\b(this weekend|the weekend|weekend)\b/.test(text)) {
    // "Next weekend", said on a Saturday or Sunday, is the one after this.
    const delta =
      local.weekday >= 6
        ? /\bnext weekend\b/.test(text)
          ? 13 - local.weekday
          : 0
        : 6 - local.weekday;
    day = local.plus({ days: delta });
  }
  // "Next week": the Saturday of next week, when people have time.
  if (!day && /\bnext week\b/.test(text)) day = local.plus({ days: 6 - local.weekday + 7 });
  // Holidays with a date ("new year's eve", "valentine's day"): the next one, today included.
  const holiday = holidayIn(text);
  if (!day && holiday) {
    let at = local.set({ month: holiday.month, day: holiday.day });
    if (at.startOf("day") < local.startOf("day")) at = at.plus({ years: 1 });
    day = at;
  }
  if (/\blate (lunch|afternoon)\b/.test(text)) partOfDay = "lateLunch";
  else if (/\blate (breakfast|morning)\b/.test(text)) partOfDay = "brunch";
  else if (/\b(late night|after dark|midnight|late)\b/.test(text))
    partOfDay = "late";
  else if (
    /\b(night|evening|dinner|sunset|(?:christmas|holiday|festive) lights|light (?:show|festival))\b/.test(
      text,
    )
  )
    partOfDay ??= "evening";
  else if (/\bbrunch\b/.test(text))
    // "Morning workout then brunch" starts in the morning.
    partOfDay = /\bmorning\b/.test(text) ? "morning" : "brunch";
  else if (/\b(afternoon|lunch)\b/.test(text)) partOfDay = "afternoon";
  else if (/\b(sunrise|sun rise|sunup|dawn|first light)\b/.test(text))
    partOfDay = "sunrise";
  else if (/\b(morning|breakfast)\b/.test(text)) partOfDay = "morning";
  else if (/\bafter (work|school|class)\b/.test(text)) partOfDay = "afterWork";
  else if (
    /\b(family day|day out|daytime|during the day|day with|beach day|museum day|spa day|park day|zoo day|shopping day|picnic day)\b/.test(
      text,
    )
  )
    partOfDay = "day";

  // New year's eve and Halloween are evenings unless they said otherwise.
  if (!partOfDay && holiday?.evening) partOfDay = "evening";
  const clock = parseClock(text);
  const startHour = {
    sunrise: 7,
    morning: 10,
    brunch: 11,
    day: 11,
    afternoon: 13,
    lateLunch: 14,
    afterWork: 17,
    evening: 18,
    late: 21,
  };
  const sunsetAsk = /\b(sunset|sun ?set|golden hour)\b/.test(text);
  // "Quick bite before a Leafs game": done by about 6:45 for a 7 pm start.
  const beforeAny =
    /\bbefore (?:a|the|our|my|their) (?:\w+ )?(?:game|show|concert|gig|play|match|movie|film|musical)\b/.test(text);
  const beforeEvent = beforeAny && !clock;
  // "Dinner before the show at 8": the 8 is the show, so eat from about 6.
  const beforeAt = beforeAny && clock && /\b(?:show|game|concert|gig|play|match|movie|film|musical)\b[^.,]*\b(?:at|starts? at)\s+\d/.test(text);
  if (day || clock || partOfDay || sunsetAsk || beforeEvent) {
    let start: DateTime = (day ?? local).startOf("day");
    if (clock && beforeAt)
      start = start.set({ hour: clock.h, minute: clock.min }).minus({ minutes: 120 });
    else if (clock) start = start.set({ hour: clock.h, minute: clock.min });
    else if (partOfDay === "sunrise") {
      // Be there a little before the sun comes up.
      const at =
        Math.floor((sunriseMinutes(start.toISODate()!) - 15) / 15) * 15;
      start = start.set({ hour: Math.floor(at / 60), minute: at % 60 });
    } else if (beforeEvent) start = start.set({ hour: 17, minute: 0 });
    else if (sunsetAsk) {
      // Get there a little before the sun goes down.
      const at = Math.floor((sunsetMinutes(start.toISODate()!) - 45) / 15) * 15;
      start = start.set({ hour: Math.floor(at / 60), minute: at % 60 });
    } else if (partOfDay)
      start = start.set({
        hour: startHour[partOfDay],
        minute: partOfDay === "evening" || partOfDay === "afterWork" ? 30 : 0,
      });
    // A named future day with no time ("Saturday") starts around noon; today starts soon.
    // A date on a named day ("date idea for Friday") is an evening.
    else if (day && !day.hasSame(local, "day"))
      start = /\b(date|date night|date idea|romantic)\b/.test(text)
        ? start.set({ hour: 18, minute: 30 })
        : start.set({ hour: 12, minute: 0 });
    else if (/\b(right now|now|asap|immediately)\b/.test(text) && !clock)
      start = roundUp(local.plus({ minutes: 10 }), 15);
    else start = roundUp(local.plus({ minutes: 45 }));
    // If that time has passed today, start soon instead (or roll to tomorrow when no day was said).
    if (start <= local.plus({ minutes: 20 })) {
      const soon = roundUp(local.plus({ minutes: 45 }));
      // A clock time that has passed today ("lunch at noon", said at 4 pm) means tomorrow,
      // never a quiet change of hour.
      // A meal that's over for today ("brunch", asked at 4 pm) means that meal tomorrow.
      const over = {
        sunrise: 9,
        morning: 12,
        brunch: 14,
        lateLunch: 16,
      } as Record<string, number>;
      const mealOver =
        !day &&
        !clock &&
        partOfDay &&
        ((over[partOfDay] !== undefined && local.hour >= over[partOfDay]) ||
          // "Lunch", asked at 3 pm or later, is tomorrow's lunch.
          (partOfDay === "afternoon" &&
            /\blunch\b/.test(text) &&
            !/\bafternoon\b/.test(text) &&
            local.hour >= 15));
      start =
        (!day && clock) || mealOver
          ? start.plus({ days: 1 })
          : /\b(right now|now|asap)\b/.test(text)
            ? roundUp(local.plus({ minutes: 10 }), 15)
            : soon;
    }
    // New year's eve runs to midnight: start at 8 and plan five hours.
    const yearEnd =
      holiday?.month === 12 && holiday.day === 31 && partOfDay === "evening" && !clock;
    if (yearEnd) start = start.set({ hour: 20, minute: 0 });
    draft.date = start.toISODate()!;
    draft.startTime = start.toFormat("HH:mm");
    draft.duration = beforeEvent || beforeAt
      ? 105
      : yearEnd
      ? 300
      : partOfDay === "late"
        ? 180
        : partOfDay === "evening"
          ? 240
          : partOfDay
            ? 240
            : undefined;
  }

  // How long
  const minutesSaid = text.match(/\b(\d{2,3})\s*-?\s*(?:minutes?|mins?)\b/);
  const hours = text.match(
    new RegExp(`\\b${NUM}(?:\\s*(?:-|to)\\s*\\d{1,2})?\\s*(?:hours?|hrs?)\\b`),
  );
  // "An hour and a half", "2 and a half hours", "1.5 hours": read before the whole-hour
  // match, which would otherwise take "1.5 hours" as five.
  const halfHours =
    text.match(
      new RegExp(`\\b${NUM}\\s+(?:hours?|hrs?)\\s+and\\s+a\\s+half\\b`),
    ) ??
    text.match(
      new RegExp(`\\b${NUM}\\s+and\\s+a\\s+half\\s+(?:hours?|hrs?)\\b`),
    ) ??
    text.match(/\b(\d{1,2})\.5\s*(?:hours?|hrs?|h)\b/);
  const hourAndHalf = /\ban hour and a half\b/.test(text);
  if ((beforeEvent || beforeAt) && !halfHours && !hourAndHalf && !hours && !minutesSaid) {
    draft.duration = 105;
    draft.fixedLength = true;
  } else if (halfHours || hourAndHalf) {
    const whole = halfHours ? num(halfHours[1]) : 1;
    draft.duration = Math.max(60, Math.min(720, (whole || 1) * 60 + 30));
    draft.fixedLength = true;
  } else if (hours) {
    draft.duration = Math.max(60, Math.min(720, num(hours[1]) * 60));
    draft.fixedLength = true;
  } else if (minutesSaid) {
    draft.duration = Math.max(60, Math.min(720, Number(minutesSaid[1])));
    draft.fixedLength = true;
  } else if (
    /\b(all day|full day|whole day|day trip|(?:all|whole|full|entire) (?:day|saturday|sunday|monday|tuesday|wednesday|thursday|friday|weekend day))\b/.test(
      text,
    )
  )
    draft.duration = 480;
  else if (/\b(quick|short|an hour|little while)\b/.test(text))
    draft.duration = 120;
  // A work meal or a lunch break is one sit-down, not an afternoon.
  else if (
    /\b(?:team|work|office|business|client|working) (?:lunch|breakfast|brunch|coffee)\b|\blunch (?:break|meeting|hour)\b|\bcoffee (?:chat|meeting)\b/.test(
      text,
    )
  )
    draft.duration = 90;
  else if (/\b(?:team|work|office|business|client) dinner\b/.test(text))
    draft.duration = 150;
  // Meeting for a coffee is an hour or so, not an afternoon.
  else if (
    /\b(?:for|grab|get|a quick|just) (?:a )?coffees?\b|\bcoffee (?:date|catch[- ]up|chat)\b|\bcatch up over coffee\b/.test(
      text,
    ) &&
    !/\b(?:then|and then|after|afterwards|dinner|lunch|brunch|walk|museum|movie|shopping)\b/.test(text)
  ) {
    draft.duration = 90;
    // With no time said, a coffee is soon in the day, or tomorrow morning in the evening.
    if (!draft.startTime) {
      let start = roundUp(local.plus({ minutes: 45 }));
      if (start.hour < 8) start = start.set({ hour: 10, minute: 0 });
      else if (start.hour >= 18)
        start = start.plus({ days: 1 }).set({ hour: 10, minute: 0 });
      draft.date = start.toISODate()!;
      draft.startTime = start.toFormat("HH:mm");
    }
  }

  // An end time ("home by 4", "10am to 8pm", "until 9") sets the length from the start.
  const end =
    text.match(
      /\b(?:home|back|done|finished|finish|wrap up|wrapped up)\s+(?:by|before|around)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/,
    ) ??
    text.match(
      /\d\s*(?:am|pm)?\s*(?:to|-|–|until|till|til)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/,
    ) ??
    text.match(
      /\b(?:until|till|til)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/,
    );
  if (end && !draft.startTime) {
    // "Home by 4" with no start: finish then, starting about three hours before (or soon).
    let eh = Number(end[1]) % 12;
    const suffix = end[3];
    if (suffix?.startsWith("p")) eh += 12;
    else if (!suffix && eh < 8) eh += 12;
    const base = day ?? local;
    let finish = base
      .startOf("day")
      .set({ hour: eh, minute: Number(end[2] ?? 0) });
    if (!day && finish <= local.plus({ minutes: 105 }))
      finish = finish.plus({ days: 1 });
    let begin = finish.minus({ minutes: draft.duration ?? 180 });
    const soonest = roundUp(local.plus({ minutes: 45 }));
    if (begin < soonest) begin = soonest;
    if (finish.diff(begin, "minutes").minutes >= 60) {
      draft.date = begin.toISODate()!;
      draft.startTime = begin.toFormat("HH:mm");
      draft.duration = Math.round(finish.diff(begin, "minutes").minutes);
      draft.fixedLength = true;
    }
  } else if (end && draft.startTime) {
    const [sh, sm] = draft.startTime.split(":").map(Number);
    let eh = Number(end[1]) % 12;
    const suffix = end[3];
    if (suffix?.startsWith("p")) eh += 12;
    // No am/pm: pick the reading that comes after the start ("home by 4" from noon is 4 pm).
    else if (!suffix && eh + 12 > sh && (eh <= sh || eh < 8)) eh += 12;
    const minutes = eh * 60 + Number(end[2] ?? 0) - (sh * 60 + sm);
    if (minutes >= 60 && minutes <= 720) {
      draft.duration = minutes;
      draft.fixedLength = true;
    }
  }

  // Getting around
  if (
    /\b(ttc|transit|subway|streetcar|go train|bus|uber|lyft|no car|without a car|don't have a car|dont have a car)\b/.test(
      text,
    )
  )
    draft.mode = "TRANSIT";
  else if (
    /\b(don't|dont|do not|not)\s+(?:want to\s+)?drive too far\b|\bshort drive\b/.test(
      text,
    )
  ) {
    draft.mode = "DRIVE";
    draft.radius = 8000;
  } else if (
    /\b(don't|dont|do not|not|no)\s+(?:want to\s+)?(?:drive|driving)\b/.test(
      text,
    )
  )
    draft.mode = "TRANSIT";
  else if (/\b(drive|driving|by car|road trip|we have a car)\b/.test(text))
    draft.mode = "DRIVE";
  else if (
    /\b(walk|walking|walkable|on foot|stroll)\b/.test(text) &&
    // "she can't walk far" is an access need, not a way of getting around.
    !/\b(can'?t|cannot|can not|doesn'?t|does not|don'?t|not|no) (?:\w+ )?walk/.test(
      text,
    ) &&
    !/\bshort walks?\b/.test(text)
  )
    draft.mode = "WALK";
  if (
    /\b(nearby|close by|near me|around here|not too far|walking distance)\b/.test(
      text,
    )
  )
    draft.radius = Math.min(
      draft.radius ?? Infinity,
      draft.mode === "DRIVE" ? 8000 : 2000,
    );

  // Weather / setting
  if (/\b(rain\w*|indoors?|inside|cold|snow\w*|freezing|stormy)\b/.test(text))
    draft.indoorOnly = true;

  // Vibes and interests, ignoring what they said they don't want ("no bars", "not into clubs").
  // "After the concert" is where they're coming from, not a stop to plan.
  const wanted = text
    .replace(
      /\b(?:no|not|without|never|avoid|skip|nothing with|not into|don'?t want)\s+(?:any\s+|a\s+|the\s+)?[a-z]+(?:\s+or\s+[a-z]+)*/g,
      " ",
    )
    .replace(
      /\b(?:after|before) (?:a|the|my|our|their) (?:\w+ )?(?:concert|show|game|movie|film|gig|play|match|class|musical)\b/g,
      " ",
    );
  for (const [v, re] of vibeWords) if (re.test(wanted)) draft.vibes.push(v);
  draft.vibes = draft.vibes.slice(0, 4);
  for (const [i, re] of interestWords)
    if (re.test(wanted)) draft.interests.push(i);
  if (draft.indoorOnly)
    draft.interests = draft.interests.filter((i) => i !== "Outdoors");

  draft.area = findMidpoint(text) ?? findArea(text);
  return draft;
}

const budgetLevels = { low: 0.5, high: 2 };
/** "Free" as a price ("free things to do", "costs nothing"), never "gluten-free" or "I'm free Saturday". */
const FREE_WORDS =
  /(?:^|[^\w-])(?:for free|free (?:things|stuff|activities|activity|events?|fun|date|ideas?|outing|plans?|day|night|afternoon|evening|options?)|things to do for free|(?:costs?|spend|spending|pay|paying) nothing|no money|zero budget|\$0(?![\d.]))(?![\w-])/;
/** How full the outing should feel, when the words say so. */
const RELAXED_WORDS =
  /\b(calm|quiet|slow|no rush|unrushed|relaxed|relaxing|low[- ]key|laid[- ]back|lazy|easy[- ]going|take it easy|not too much)\b/;
const PACKED_WORDS =
  /\b(packed|pack it in|as much as (?:we|i) can|lots of stops|busy day|cram|jam[- ]packed|action[- ]packed)\b/;

/**
 * Merge the interpreted draft with the taste profile into a complete, validated
 * PlanRequest. Explicit words beat profile defaults; profile beats app defaults.
 */
export function buildRequest(
  prompt: string,
  draft: Draft,
  profile: Pick<
    TasteProfile,
    | "companions"
    | "pace"
    | "alcoholFree"
    | "vibes"
    | "interests"
    | "budget"
    | "mode"
    | "homeArea"
    | "dietary"
    | "accessibility"
    | "affinity"
    | "disliked"
  >,
  now: DateTime,
  overrides: { area?: Area; excludedPlaceIds?: string[] } = {},
): PlanRequest {
  const area =
    overrides.area ?? draft.area ?? areaByKey(profile.homeArea) ?? defaultArea;
  const local = now.setZone(area.timezone);
  // A number of people with nobody named ("for 6 people") is a group, not a date.
  const companions =
    draft.companions ??
    (draft.participants &&
    draft.participants >= 3 &&
    (profile.companions === "partner" || profile.companions === "solo")
      ? "friends"
      : draft.participants === 1
        ? "solo"
        : profile.companions);
  const participants =
    draft.participants ??
    (companions === "solo"
      ? 1
      : companions === "friends"
        ? 4
        : companions === "family"
          ? 4
          : 2);
  const mode = draft.mode ?? profile.mode;
  let date = draft.date;
  let startTime = draft.startTime;
  if (!date || !startTime) {
    // No time given: this evening if there's room, otherwise tomorrow evening.
    let start: DateTime = local.startOf("day").set({ hour: 18, minute: 30 });
    if (start <= local.plus({ minutes: 30 }))
      start = roundUp(local.plus({ minutes: 45 }));
    if (start.hour >= 22 || start.hour < 8)
      start = local
        .plus({ days: 1 })
        .startOf("day")
        .set({ hour: 18, minute: 30 });
    date = start.toISODate()!;
    startTime = start.toFormat("HH:mm");
  }
  const perPersonDefault =
    profile.budget * (draft.budgetLevel ? budgetLevels[draft.budgetLevel] : 1);
  const budget = draft.free
    ? 0
    : draft.budget
      ? draft.budget.basis === "total"
        ? Math.round((draft.budget.amount / participants) * 100) / 100
        : draft.budget.amount
      : Math.round(perPersonDefault);
  // Not drinking is a need, not a mood: words in the prompt or the saved notes turn it on.
  const alcoholFree =
    profile.alcoholFree ||
    Boolean(draft.alcoholFree) ||
    ALCOHOL_FREE_WORDS.test(` ${profile.dietary.toLowerCase()} `);
  const dietary = [
    profile.dietary.trim(),
    ...(draft.dietary ?? []).filter(
      (d) => !profile.dietary.toLowerCase().includes(d),
    ),
  ]
    .filter(Boolean)
    .join(", ")
    .slice(0, 300);
  const accessibility = [
    profile.accessibility.trim(),
    ...(draft.access ?? []).filter(
      (a) => !profile.accessibility.toLowerCase().includes(a),
    ),
  ]
    .filter(Boolean)
    .join(", ")
    .slice(0, 300);
  const interests = (
    draft.interests.length
      ? draft.interests
      : profile.interests.length
        ? profile.interests
        : (["Surprise me"] as Interest[])
  ).filter((i) => !(alcoholFree && i === "Nightlife"));
  return PlanRequest.parse({
    location: toLocation(area),
    area: {
      center: area.center,
      radius: Math.min(20000, draft.radius ?? defaultRadius(mode)),
      locked: true,
    },
    prompt: [
      prompt.trim(),
      draft.occasion ? `Occasion: ${draft.occasion}.` : "",
      alcoholFree ? "No alcohol-focused places." : "",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 1500),
    interests: (() => {
      // A plan with no meals doesn't lead with food.
      const kept = draft.skipFood
        ? interests.filter((i) => i !== "Food & drinks")
        : interests;
      return kept.length
        ? [...new Set(kept)].slice(0, 10)
        : (["Surprise me"] as Interest[]);
    })(),
    skipFood: draft.skipFood ?? false,
    // A usual "romantic" mood belongs to dates; it isn't carried into a family or friends outing.
    vibes: (draft.vibes.length
      ? draft.vibes
      : profile.vibes.filter(
          (v) => v !== "romantic" || companions === "partner",
        )
    ).slice(0, 4),
    companions,
    date,
    startTime,
    duration: draft.duration ?? 240,
    fixedLength: draft.fixedLength ?? false,
    budget,
    budgetBasis: draft.budget?.basis ?? "person",
    hardBudget: Boolean(draft.free),
    participants,
    mode,
    indoorOnly: draft.indoorOnly ?? false,
    pace: draft.pace ?? profile.pace,
    alcoholFree,
    affinity: profile.affinity,
    excludedPlaceIds: [
      ...new Set([...(overrides.excludedPlaceIds ?? []), ...profile.disliked]),
    ].slice(0, 100),
    dietary,
    accessibility,
  });
}

/** Human-readable chips describing what was understood, for the confirm row. */
export function describe(request: PlanRequest, now?: DateTime) {
  const start = DateTime.fromISO(`${request.date}T${request.startTime}`, {
    zone: request.location.timezone,
  });
  const today = (now ?? DateTime.now())
    .setZone(request.location.timezone)
    .startOf("day");
  const days = Math.round(start.startOf("day").diff(today, "days").days);
  const dayLabel =
    days === 0
      ? "Today"
      : days === 1
        ? "Tomorrow"
        : start.toFormat("ccc d LLL");
  const firstDate = /Occasion: first date/.test(request.prompt);
  const who = {
    partner: firstDate ? "A first date" : "The two of you",
    friends: `Group of ${request.participants}`,
    solo: "Just you",
    family: `Family of ${request.participants}`,
  }[request.companions ?? "partner"];
  const money = (n: number) => `$${Math.round(n)}`;
  const budget =
    request.budgetBasis === "total"
      ? `${money(request.budget * request.participants)} total · ${money(request.budget)}/person`
      : `${money(request.budget)}/person`;
  const travel = { WALK: "On foot", TRANSIT: "Transit", DRIVE: "Driving" }[
    request.mode
  ];
  return {
    who,
    when: `${dayLabel}, ${start.toFormat("h:mm a")}`,
    length: `${Math.round((request.duration / 60) * 10) / 10}h`,
    budget,
    travel: `${travel} · ${request.area.radius >= 1000 ? `${request.area.radius / 1000} km` : `${request.area.radius} m`}`,
    area: request.location.name,
    vibe: request.vibes.map((v) => v[0].toUpperCase() + v.slice(1)).join(" · "),
    indoor: request.indoorOnly ? "Indoors" : "",
    alcohol: request.alcoholFree ? "Alcohol-free" : "",
    // What we heard about needs, so people see it was received (and that it's asked of venues, not verified).
    needs: [
      ...(request.dietary.match(
        /vegan|vegetarian|halal|kosher|gluten-free|nut allergy|dairy-free/gi,
      ) ?? []),
      /wheelchair/i.test(request.accessibility)
        ? "Wheelchair access"
        : /step-free|short walks|cane|stairs/i.test(request.accessibility)
          ? "Step-free"
          : "",
    ]
      .filter(Boolean)
      .map((n) => n[0].toUpperCase() + n.slice(1))
      .filter((n, i, all) => all.indexOf(n) === i)
      .join(" · "),
  };
}

/**
 * Apply needs stated anywhere in free text (the prompt, the saved notes, "none of these?"
 * feedback, a Magic Edit instruction) to a request, on the server too, so a client that
 * missed them can't produce a plan that ignores them.
 */
export function withStatedNeeds(
  request: PlanRequest,
  ...texts: (string | undefined)[]
): PlanRequest {
  const text = ` ${[request.prompt, request.dietary, ...texts].filter(Boolean).join(" ").toLowerCase().replace(/[’']/g, "'")} `;
  const alcoholFree = request.alcoholFree || ALCOHOL_FREE_WORDS.test(text);
  const diets = DIET_WORDS.filter(
    ([d, re]) => re.test(text) && !request.dietary.toLowerCase().includes(d),
  ).map(([d]) => d);
  if (alcoholFree === request.alcoholFree && !diets.length) return request;
  const interests = request.interests.filter(
    (i) => !(alcoholFree && i === "Nightlife"),
  );
  return {
    ...request,
    alcoholFree,
    interests: interests.length ? interests : ["Surprise me"],
    dietary: [request.dietary.trim(), ...diets]
      .filter(Boolean)
      .join(", ")
      .slice(0, 300),
  };
}
