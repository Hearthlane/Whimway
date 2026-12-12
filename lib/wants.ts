/**
 * The specific things a person asked for ("ramen", "a dessert crawl", "rooftop drinks"),
 * turned into place searches, so the shortlist holds them and not only broad categories.
 */
const WANTS: [RegExp, string, boolean][] = [
  // [words, search, is it food or drink]
  [/\bramen\b/, "ramen", true],
  [/\bsushi\b/, "sushi", true],
  [/\bdim sum\b/, "dim sum", true],
  [/\bpho\b/, "pho", true],
  [/\btacos?\b/, "tacos", true],
  [/\bpizza\b/, "pizza", true],
  [/\bburgers?\b/, "burgers", true],
  [/\bdumplings?\b/, "dumplings", true],
  [/\bshawarma\b/, "shawarma", true],
  [/\bpoutine\b/, "poutine", true],
  [/\b(?:korean )?bbq\b|\bbarbecue\b/, "barbecue restaurants", true],
  [/\b(?:bubble tea|boba)\b/, "bubble tea", true],
  [
    /\b(korean|japanese|thai|vietnamese|indian|italian|mexican|chinese|greek|ethiopian|caribbean|jamaican|lebanese|persian|filipino|portuguese|spanish|french|turkish|middle eastern|afghan|pakistani|sri lankan|malaysian|peruvian|brazilian) (?:food|restaurants?|dinner|lunch|cuisine|place)\b/,
    "$1 restaurants",
    true,
  ],
  [/\bdesserts?\b|\bsweets\b|\bsweet tooth\b|\bice cream\b|\bgelato\b/, "dessert shops", true],
  [/\bhot (?:chocolate|cocoa)\b/, "hot chocolate", true],
  [/\bbrunch\b/, "brunch", true],
  [/\bbreakfast\b/, "breakfast", true],
  [/\b(?:bakery|bakeries|pastry|pastries|croissants?|donuts?|doughnuts?)\b/, "bakeries", true],
  [/\brooftop\b/, "rooftop bars and patios", true],
  [/\bcocktails?\b/, "cocktail bars", true],
  [/\bwine\b/, "wine bars", true],
  [/\b(?:brewery|breweries|craft beer)\b/, "breweries", true],
  [/\bjazz\b/, "jazz bars", false],
  [/\blive music\b|\bconcerts?\b|\bgigs?\b/, "live music venues", false],
  [/\bkaraoke\b/, "karaoke", false],
  [/\b(?:rock )?climbing\b|\bbouldering\b/, "climbing gyms", false],
  [/\bskating\b|\bskate\b/, "skating rinks", false],
  [/\bbowling\b/, "bowling", false],
  [/\bescape rooms?\b/, "escape rooms", false],
  [/\barcades?\b/, "arcades", false],
  [/\bboard games?\b/, "board game cafes", false],
  [/\bmini[- ]?golf\b/, "mini golf", false],
  [/\baxe throwing\b/, "axe throwing", false],
  [/\bcomedy\b|\bstand-up\b/, "comedy clubs", false],
  [/\bmuseums?\b/, "museums", false],
  [/\b(?:art )?galler(?:y|ies)\b/, "art galleries", false],
  [/\b(?:bookstores?|bookshops?|book stores?)\b/, "bookstores", false],
  [/\b(?:thrift\w*|vintage)\b/, "thrift and vintage shops", false],
  [/\b(?:anime|manga|comics?|comic books?)\b/, "anime and comic shops", false],
  [/\b(?:record stores?|record shops?|vinyl)\b/, "record stores", false],
  [/\b(?:christmas|holiday|festive) lights\b|\blight (?:show|festival)\b/, "holiday light displays", false],
  [/\b(?:christmas|holiday) market\b|\bwinter village\b/, "holiday markets", false],
  [/\bspa\b/, "spas", false],
  [/\b(?:movies?|films?|cinema)\b/, "movie theatres", false],
  [/\bhik(?:e|es|ing)\b|\btrails?\b/, "hiking trails", false],
  [/\bbeach(?:es)?\b/, "beaches", false],
  [/\bzoo\b/, "zoo", false],
  [/\baquarium\b/, "aquarium", false],
];
/** Words that take back what follows ("no movies", "not food", "without drinks"). */
const NEGATED =
  /\b(?:no|not|without|skip(?:ping)?|hate|don'?t (?:want|like)|nothing with)\s+(?:any\s+|a\s+|the\s+)?[a-z'-]+(?:\s+[a-z'-]+)?/g;

/** Up to `max` place searches for what the person named, in the order they said them. */
export function specificSearches(
  prompt: string,
  options: { skipFood?: boolean; max?: number } = {},
): string[] {
  const text = prompt.toLowerCase().replace(NEGATED, " ");
  const found: { at: number; search: string }[] = [];
  for (const [words, search, food] of WANTS) {
    if (food && options.skipFood) continue;
    const m = words.exec(text);
    if (!m) continue;
    const query = search.replace("$1", m[1] ?? "");
    if (!found.some((f) => f.search === query))
      found.push({ at: m.index, search: query });
  }
  return found
    .sort((a, b) => a.at - b.at)
    .slice(0, options.max ?? 2)
    .map((f) => f.search);
}
