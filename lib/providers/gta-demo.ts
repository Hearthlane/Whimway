// Development-only demo catalogue for the Greater Toronto beta.
//
// Venue identities are well-known public places so the demo feels realistic, but
// coordinates are approximate and ALL hours, prices and ratings below are illustrative
// estimates — never live data. Plans built from this catalogue are flagged `demo: true`,
// are labelled throughout the UI, cannot be cloud-published, and are disabled in production.
import {
  CandidatePlace,
  type OpeningPeriod,
  type PlanRequest,
  type Selection,
} from "../schema";
import { distance } from "../geo";
import { hoursCheck } from "../hours";
import { localStart } from "../time";
import { voice } from "./demo-voice";
import { activities, inGroup } from "../guide";
import { mealsFor, stopsFor, sunsetMinutes } from "../arc";
// Parks and trails are dark after sunset; lit squares and landmarks are fine.
const isNature = (p: CandidatePlace) =>
  /park|hiking|beach|garden|campground|picnic|playground|trail|ravine|conservation/.test(
    `${p.types[0] ?? ""} ${p.category}`.toLowerCase(),
  ) && !/amusement|theme|water_park|skating|rink/.test(p.types.join(" "));

/** Two places are the same kind of outing (both games, both shows) even if named differently. */
const sameActivity = (a: CandidatePlace, b: CandidatePlace) =>
  activities.some((g) => g.key !== "drinks" && inGroup(a, g) && inGroup(b, g));

type Row = [
  key: string,
  name: string,
  lat: number,
  lng: number,
  category: string,
  types: string[],
  price: [number, number] | null, // CAD per person; null = unknown
  hours: [number, number, number[]?] | "always" | "unknown", // open hour, close hour (may pass midnight), days (0=Sun)
];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const rows: Row[] = [
  // Downtown & waterfront
  [
    "ripleys",
    "Ripley's Aquarium of Canada",
    43.6424,
    -79.386,
    "aquarium",
    ["aquarium", "tourist_attraction"],
    [40, 50],
    [9, 23],
  ],
  [
    "cn-tower",
    "CN Tower",
    43.6426,
    -79.3871,
    "observation deck",
    ["observation_deck", "tourist_attraction"],
    [45, 60],
    [9, 22],
  ],
  [
    "steam-whistle",
    "Steam Whistle Brewing",
    43.6416,
    -79.3854,
    "brewery",
    ["brewery", "bar"],
    [20, 32],
    [12, 22],
  ],
  [
    "tiff",
    "TIFF Lightbox",
    43.6465,
    -79.3903,
    "cinema",
    ["movie_theater", "art_gallery"],
    [16, 22],
    [12, 23],
  ],
  [
    "pai",
    "Pai Northern Thai Kitchen",
    43.6479,
    -79.3887,
    "thai restaurant",
    ["thai_restaurant", "restaurant"],
    [25, 40],
    [11, 22],
  ],
  [
    "bar-buca",
    "Bar Buca",
    43.6447,
    -79.3999,
    "italian restaurant",
    ["italian_restaurant", "restaurant", "bar"],
    [30, 55],
    [9, 23],
  ],
  [
    "graffiti-alley",
    "Graffiti Alley",
    43.648,
    -79.399,
    "street art",
    ["tourist_attraction", "art"],
    [0, 0],
    "always",
  ],
  [
    "dineen",
    "Dineen Coffee Co.",
    43.6515,
    -79.379,
    "café",
    ["cafe", "coffee_shop"],
    [6, 12],
    [7, 19],
  ],
  [
    "ago",
    "Art Gallery of Ontario",
    43.6536,
    -79.3925,
    "art gallery",
    ["art_gallery", "museum"],
    [25, 30],
    [10, 17, [2, 3, 4, 5, 6, 0]],
  ],
  [
    "allan-gardens",
    "Allan Gardens Conservatory",
    43.6617,
    -79.3747,
    "conservatory",
    ["tourist_attraction", "conservatory"],
    [0, 0],
    [10, 17],
  ],
  [
    "st-lawrence",
    "St. Lawrence Market",
    43.6487,
    -79.3716,
    "food market",
    ["market", "food"],
    [10, 25],
    [8, 17, [2, 3, 4, 5, 6]],
  ],
  [
    "sugar-beach",
    "Sugar Beach",
    43.6436,
    -79.3667,
    "waterfront park",
    ["park", "beach"],
    [0, 0],
    "always",
  ],
  [
    "island",
    "Toronto Island Park (via ferry)",
    43.6205,
    -79.3787,
    "island park",
    ["park", "tourist_attraction"],
    [9, 10],
    [8, 22],
  ],
  // Kensington, Queen West, Ossington, Annex
  [
    "kensington",
    "Kensington Market",
    43.6547,
    -79.4006,
    "market",
    ["market", "shopping", "tourist_attraction"],
    [0, 0],
    [10, 19],
  ],
  [
    "grey-gardens",
    "Grey Gardens",
    43.6545,
    -79.4012,
    "wine bar",
    ["wine_bar", "restaurant", "bar"],
    [45, 75],
    [17, 24],
  ],
  [
    "bar-raval",
    "Bar Raval",
    43.6556,
    -79.41,
    "cocktail bar",
    ["cocktail_bar", "bar", "tapas_restaurant"],
    [35, 55],
    [11, 2],
  ],
  [
    "libretto",
    "Pizzeria Libretto Ossington",
    43.6491,
    -79.4199,
    "pizza restaurant",
    ["pizza_restaurant", "restaurant"],
    [25, 40],
    [12, 22],
  ],
  [
    "bang-bang",
    "Bang Bang Ice Cream",
    43.6497,
    -79.4198,
    "dessert",
    ["ice_cream_shop", "dessert_shop"],
    [8, 12],
    [12, 23],
  ],
  [
    "track-field",
    "Track & Field Bar",
    43.6463,
    -79.4177,
    "games bar",
    ["bar", "game", "bowling"],
    [25, 40],
    [17, 2],
  ],
  [
    "trinity-bellwoods",
    "Trinity Bellwoods Park",
    43.6475,
    -79.4135,
    "park",
    ["park"],
    [0, 0],
    "always",
  ],
  [
    "nadege",
    "Nadège Patisserie",
    43.6466,
    -79.4115,
    "patisserie",
    ["bakery", "dessert_shop", "cafe"],
    [8, 15],
    [9, 19],
  ],
  [
    "snakes-lattes",
    "Snakes & Lattes Annex",
    43.6648,
    -79.4135,
    "board game café",
    ["cafe", "game", "bar"],
    [15, 30],
    [11, 24],
  ],
  [
    "rom",
    "Royal Ontario Museum",
    43.6677,
    -79.3948,
    "museum",
    ["museum", "tourist_attraction"],
    [26, 26],
    [10, 17],
  ],
  [
    "casa-loma",
    "Casa Loma",
    43.678,
    -79.4094,
    "historic castle",
    ["historical_landmark", "museum", "tourist_attraction"],
    [40, 45],
    [9, 17],
  ],
  // Distillery, east end
  [
    "distillery",
    "The Distillery District",
    43.6503,
    -79.3596,
    "historic district",
    ["historical_landmark", "tourist_attraction", "shopping"],
    [0, 0],
    [10, 22],
  ],
  [
    "balzacs",
    "Balzac's Coffee Distillery",
    43.6503,
    -79.3594,
    "café",
    ["cafe", "coffee_shop"],
    [6, 12],
    [7, 19],
  ],
  [
    "el-catrin",
    "El Catrin Destileria",
    43.6504,
    -79.3592,
    "mexican restaurant",
    ["mexican_restaurant", "restaurant", "bar"],
    [40, 70],
    [11, 23],
  ],
  [
    "riverdale",
    "Riverdale Park East (skyline view)",
    43.671,
    -79.353,
    "park",
    ["park"],
    [0, 0],
    "always",
  ],
  [
    "brick-works",
    "Evergreen Brick Works",
    43.6845,
    -79.3654,
    "park & market",
    ["park", "market"],
    [0, 0],
    [9, 17],
  ],
  [
    "rorschach",
    "Rorschach Brewing Co.",
    43.662,
    -79.3335,
    "brewery",
    ["brewery", "bar"],
    [20, 35],
    [12, 23],
  ],
  [
    "lady-marmalade",
    "Lady Marmalade",
    43.6633,
    -79.3395,
    "brunch",
    ["breakfast_restaurant", "restaurant"],
    [20, 30],
    [8, 15],
  ],
  // North York & Scarborough
  [
    "aga-khan",
    "Aga Khan Museum",
    43.7253,
    -79.332,
    "museum",
    ["museum", "art_gallery"],
    [20, 20],
    [10, 18, [2, 3, 4, 5, 6, 0]],
  ],
  [
    "botanical",
    "Toronto Botanical Garden",
    43.7339,
    -79.3584,
    "garden",
    ["garden", "park"],
    [0, 0],
    [8, 20],
  ],
  [
    "mel-lastman",
    "Mel Lastman Square",
    43.7676,
    -79.4141,
    "plaza",
    ["plaza", "park"],
    [0, 0],
    "always",
  ],
  [
    "bluffers",
    "Bluffer's Park & Scarborough Bluffs",
    43.7066,
    -79.234,
    "waterfront park",
    ["park", "beach", "hiking_area"],
    [0, 0],
    "always",
  ],
  // Markham & Unionville
  [
    "pacific-mall",
    "Pacific Mall",
    43.8255,
    -79.3065,
    "asian mall & food court",
    ["shopping_mall", "food_court", "market"],
    [10, 30],
    [11, 21],
  ],
  [
    "unionville",
    "Main Street Unionville",
    43.8685,
    -79.3115,
    "historic main street",
    ["historical_landmark", "tourist_attraction", "shopping"],
    [0, 0],
    [10, 21],
  ],
  [
    "toogood",
    "Toogood Pond Park",
    43.8724,
    -79.3175,
    "park",
    ["park"],
    [0, 0],
    "always",
  ],
  [
    "milne",
    "Milne Dam Conservation Park",
    43.879,
    -79.269,
    "conservation park",
    ["park", "hiking_area"],
    [0, 0],
    [8, 20],
  ],
  // Richmond Hill
  [
    "mill-pond",
    "Mill Pond Park",
    43.8808,
    -79.4466,
    "park",
    ["park"],
    [0, 0],
    "always",
  ],
  [
    "rh-theatre",
    "Richmond Hill Centre for the Performing Arts",
    43.8786,
    -79.4383,
    "theatre",
    ["performing_arts_theater"],
    null,
    "unknown",
  ],
  [
    "lake-wilcox",
    "Lake Wilcox Park",
    43.948,
    -79.436,
    "lakeside park",
    ["park", "beach"],
    [0, 0],
    "always",
  ],
  [
    "hillcrest",
    "Hillcrest Mall",
    43.853,
    -79.431,
    "shopping mall",
    ["shopping_mall", "food_court"],
    [0, 25],
    [10, 21],
  ],
  // Vaughan
  [
    "dave-busters",
    "Dave & Buster's Vaughan Mills",
    43.8247,
    -79.5395,
    "arcade & sports bar",
    ["amusement_center", "bar", "game", "restaurant"],
    [20, 45],
    [11, 24],
  ],
  [
    "reptilia",
    "Reptilia Zoo Vaughan",
    43.8227,
    -79.525,
    "indoor reptile zoo",
    ["tourist_attraction", "reptile_centre"],
    [25, 30],
    [10, 18],
  ],
  [
    "vaughan-mills",
    "Vaughan Mills",
    43.8253,
    -79.5389,
    "shopping mall",
    ["shopping_mall", "food_court"],
    [0, 30],
    [10, 21],
  ],
  [
    "legoland",
    "LEGOLAND Discovery Centre Toronto",
    43.8258,
    -79.5384,
    "indoor attraction",
    ["amusement_center", "tourist_attraction", "game"],
    [30, 35],
    [10, 19],
  ],
  [
    "wonderland",
    "Canada's Wonderland",
    43.843,
    -79.539,
    "theme park (seasonal)",
    ["amusement_park", "tourist_attraction"],
    [50, 80],
    "unknown",
  ],
  [
    "kortright",
    "Kortright Centre for Conservation",
    43.8312,
    -79.5916,
    "nature centre",
    ["park", "hiking_area"],
    [0, 10],
    [9, 16],
  ],
  // Late-evening and rainy-day additions
  [
    "rec-room",
    "The Rec Room",
    43.6411,
    -79.3856,
    "arcade & games bar",
    ["amusement_center", "bar", "game", "restaurant"],
    [20, 40],
    [11, 24],
  ],
  [
    "second-city",
    "The Second City Toronto",
    43.6417,
    -79.3806,
    "comedy theatre",
    ["performing_arts_theater", "comedy_club"],
    [30, 45],
    [18, 23],
  ],
  [
    "nathan-phillips",
    "Nathan Phillips Square",
    43.6525,
    -79.3835,
    "city square",
    ["plaza", "tourist_attraction"],
    [0, 0],
    "always",
  ],
  [
    "harbourfront",
    "Harbourfront Centre",
    43.6387,
    -79.3826,
    "waterfront arts centre",
    ["cultural_center", "tourist_attraction", "art_gallery"],
    [0, 0],
    [10, 22],
  ],
  [
    "barchef",
    "BarChef",
    43.6478,
    -79.3978,
    "cocktail bar",
    ["cocktail_bar", "bar"],
    [20, 40],
    [18, 1],
  ],
  [
    "ddo",
    "David Dunlap Observatory",
    43.8627,
    -79.4222,
    "observatory",
    ["observatory", "tourist_attraction", "museum"],
    [15, 25],
    [19, 23, [5, 6]],
  ],
  [
    "colossus",
    "Cineplex Cinemas Vaughan",
    43.7877,
    -79.544,
    "cinema",
    ["movie_theater"],
    [15, 22],
    [12, 24],
  ],
  // More places to eat, so guided planning has real choices per cuisine
  [
    "kinka",
    "Kinka Izakaya",
    43.6603,
    -79.3789,
    "japanese restaurant",
    ["japanese_restaurant", "restaurant", "bar"],
    [30, 50],
    [17, 24],
  ],
  [
    "mothers-dumplings",
    "Mother's Dumplings",
    43.6577,
    -79.3997,
    "chinese restaurant",
    ["chinese_restaurant", "restaurant"],
    [15, 28],
    [11, 22],
  ],
  [
    "sansotei",
    "Sansotei Ramen",
    43.6553,
    -79.3866,
    "ramen restaurant",
    ["ramen_restaurant", "japanese_restaurant", "restaurant"],
    [16, 24],
    [11, 22],
  ],
  [
    "buk-chang-dong",
    "Buk Chang Dong Soon Tofu",
    43.6636,
    -79.417,
    "korean restaurant",
    ["korean_restaurant", "restaurant"],
    [14, 22],
    [11, 22],
  ],
  [
    "seven-lives",
    "Seven Lives Tacos",
    43.6545,
    -79.4006,
    "mexican restaurant",
    ["mexican_restaurant", "restaurant"],
    [10, 20],
    [12, 19],
  ],
  [
    "la-carnita",
    "La Carnita",
    43.6557,
    -79.4098,
    "mexican restaurant",
    ["mexican_restaurant", "restaurant", "bar"],
    [25, 45],
    [17, 23],
  ],
  [
    "terroni",
    "Terroni Queen West",
    43.647,
    -79.4057,
    "italian restaurant",
    ["italian_restaurant", "restaurant"],
    [28, 50],
    [12, 22],
  ],
  [
    "burgers-priest",
    "The Burger's Priest",
    43.6487,
    -79.3961,
    "burger restaurant",
    ["hamburger_restaurant", "american_restaurant", "restaurant"],
    [14, 24],
    [11, 22],
  ],
  [
    "frans",
    "Fran's Restaurant",
    43.6613,
    -79.3838,
    "diner",
    ["diner", "american_restaurant", "restaurant"],
    [16, 30],
    [7, 23],
  ],
  [
    "banjara",
    "Banjara Indian Cuisine",
    43.6635,
    -79.4186,
    "indian restaurant",
    ["indian_restaurant", "restaurant"],
    [20, 35],
    [12, 22],
  ],
  [
    "paramount",
    "Paramount Fine Foods",
    43.6569,
    -79.3813,
    "middle eastern restaurant",
    ["middle_eastern_restaurant", "lebanese_restaurant", "restaurant"],
    [16, 30],
    [11, 23],
  ],
  [
    "ding-tai-fung",
    "Ding Tai Fung",
    43.8497,
    -79.3516,
    "chinese restaurant",
    ["chinese_restaurant", "dim_sum_restaurant", "restaurant"],
    [18, 32],
    [11, 21],
  ],
  [
    "congee-queen",
    "Congee Queen",
    43.8262,
    -79.3063,
    "chinese restaurant",
    ["chinese_restaurant", "restaurant"],
    [15, 30],
    [10, 23],
  ],
  // More things to do, so each kind of fun has real choices
  [
    "ballroom",
    "The Ballroom Bowl",
    43.6487,
    -79.3907,
    "bowling & sports bar",
    ["bowling_alley", "bar", "game"],
    [20, 40],
    [12, 26],
  ],
  [
    "spin",
    "SPiN Toronto",
    43.6442,
    -79.3977,
    "ping pong bar",
    ["bar", "game", "amusement_center"],
    [15, 35],
    [16, 26],
  ],
  [
    "tilt",
    "Tilt Arcade Bar",
    43.6655,
    -79.4107,
    "arcade bar",
    ["amusement_center", "bar", "game"],
    [10, 25],
    [16, 26],
  ],
  [
    "batl",
    "BATL Axe Throwing",
    43.656,
    -79.3563,
    "axe throwing",
    ["amusement_center", "game"],
    [30, 45],
    [12, 23],
  ],
  [
    "captive",
    "Captive Escape Rooms",
    43.6535,
    -79.3792,
    "escape room",
    ["amusement_center", "game", "escape_room"],
    [28, 35],
    [11, 23],
  ],
  [
    "lob",
    "Lob Toronto",
    43.6583,
    -79.3506,
    "indoor bocce golf bar",
    ["amusement_center", "bar", "game"],
    [25, 40],
    [12, 24],
  ],
  [
    "for-the-win",
    "For The Win Board Game Caf\u00e9",
    43.7075,
    -79.3977,
    "board game caf\u00e9",
    ["cafe", "game"],
    [8, 20],
    [12, 23],
  ],
  [
    "comedy-bar",
    "Comedy Bar",
    43.661,
    -79.4287,
    "comedy club",
    ["comedy_club", "performing_arts_theater", "bar"],
    [15, 30],
    [19, 24],
  ],
  [
    "scotiabank",
    "Scotiabank Theatre Toronto",
    43.6488,
    -79.3912,
    "cinema",
    ["movie_theater"],
    [15, 24],
    [11, 24],
  ],
  [
    "royal-alex",
    "Royal Alexandra Theatre",
    43.6473,
    -79.3877,
    "theatre",
    ["performing_arts_theater"],
    [60, 150],
    [19, 23],
  ],
  [
    "paradise",
    "Paradise Theatre",
    43.661,
    -79.4302,
    "indie cinema",
    ["movie_theater", "bar"],
    [14, 20],
    [17, 24],
  ],
  [
    "illusions",
    "Museum of Illusions",
    43.6497,
    -79.3711,
    "interactive museum",
    ["museum", "tourist_attraction", "amusement_center"],
    [24, 30],
    [10, 20],
  ],
  [
    "hhof",
    "Hockey Hall of Fame",
    43.6473,
    -79.3774,
    "museum",
    ["museum", "tourist_attraction"],
    [20, 26],
    [10, 18],
  ],
  [
    "little-canada",
    "Little Canada",
    43.6565,
    -79.381,
    "miniature attraction",
    ["tourist_attraction", "museum"],
    [26, 36],
    [10, 19],
  ],
  [
    "bata",
    "Bata Shoe Museum",
    43.6672,
    -79.4002,
    "museum",
    ["museum"],
    [10, 14],
    [10, 17],
  ],
  [
    "high-park",
    "High Park",
    43.6465,
    -79.4637,
    "park",
    ["park", "hiking_area"],
    [0, 0],
    "always",
  ],
  [
    "hto",
    "HTO Park",
    43.6377,
    -79.3883,
    "waterfront park",
    ["park", "beach"],
    [0, 0],
    "always",
  ],
  [
    "bellwoods-brewery",
    "Bellwoods Brewery",
    43.6471,
    -79.4199,
    "brewery",
    ["brewery", "bar"],
    [15, 30],
    [12, 23],
  ],
  [
    "mahjong",
    "Mahjong Bar",
    43.6496,
    -79.4204,
    "cocktail bar",
    ["cocktail_bar", "bar"],
    [20, 40],
    [18, 26],
  ],
  [
    "millie",
    "Millie Desserts",
    43.6532,
    -79.3984,
    "dessert",
    ["dessert_shop", "cafe"],
    [8, 15],
    [12, 22],
  ],
];

function periods(h: Row[7]): OpeningPeriod[] {
  if (h === "always") return [{ open: { day: 0, hour: 0, minute: 0 } }];
  if (h === "unknown") return [];
  const [open, close, days = ALL] = h;
  return days.map((day) => ({
    open: { day, hour: open, minute: 0 },
    close:
      close >= 24 || close <= open
        ? { day: (day + 1) % 7, hour: close % 24, minute: 0 }
        : { day, hour: close, minute: 0 },
  }));
}

export const gtaCatalog: CandidatePlace[] = rows.map(
  ([key, name, lat, lng, category, types, price, hours]) =>
    CandidatePlace.parse({
      id: `gta-${key}`,
      name,
      point: { lat, lng },
      address: "Demo data · approximate location",
      category,
      types,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} Ontario`)}`,
      rating: 4.4,
      reviews: 800,
      photos: [],
      price: price
        ? {
            low: price[0],
            high: price[1],
            currency: "CAD",
            source: price[0] === 0 ? "free-browse" : "provider-range",
            confidence: "category-estimate",
            optional: price[0] === 0,
          }
        : {
            low: null,
            high: null,
            currency: "CAD",
            source: "unknown",
            confidence: "unknown",
            optional: false,
          },
      hours:
        hours === "unknown"
          ? []
          : [
              hours === "always"
                ? "Open access (demo estimate)"
                : `Demo estimate: ${hours[0]}:00–${hours[1] % 24}:00`,
            ],
      periods: periods(hours),
      hoursSource: hours === "unknown" ? "unknown" : "typical",
      timezone: "America/Toronto",
      wheelchairAccessible: true,
      businessStatus: "OPERATIONAL",
    }),
);

/** The GTA demo catalogue serves any non-legacy request whose centre is in the GTA. */
export function inGta(req: Pick<PlanRequest, "location">) {
  const { lat, lng } = req.location.center;
  return (
    req.location.placeId !== "fixture-toronto" &&
    lat > 43.4 &&
    lat < 44.2 &&
    lng > -80 &&
    lng < -78.9
  );
}

// ---------- Demo selection: a transparent heuristic stand-in for the LLM ----------
const vibeTypes: Record<string, RegExp> = {
  romantic:
    /wine|cocktail|observation|dessert|patisserie|aquarium|island|skyline|castle|conservatory|italian/,
  adventurous:
    /game|amusement|island|bluffs|hiking|aquarium|observation|street art|bowling/,
  cozy: /cafe|café|bakery|patisserie|wine|board game|dessert/,
  cinematic: /cinema|observation|castle|skyline|street art|aquarium|historic/,
  chill: /park|cafe|café|garden|conservatory|brewery/,
  lively: /bar|market|brewery|food_court|game/,
  artsy: /gallery|museum|art|theatre|cinema|historic/,
  foodie: /restaurant|market|bakery|dessert|patisserie|food/,
  outdoorsy: /park|beach|hiking|garden|island/,
  playful: /game|bowling|amusement|board game|arcade/,
};
// A meal is a venue whose primary purpose is eating (not a mall that happens to have a food court).
const isMeal = (p: CandidatePlace) =>
  /restaurant|brunch|food court|steak ?house|diner|bistro|brewpub|gastropub|hot pot/.test(
    p.category,
  ) ||
  /restaurant|food_court|steak_house|diner|bistro|brewpub|gastropub/.test(
    p.types[0] ?? "",
  );
const isSweetOrDrink = (p: CandidatePlace) =>
  /dessert|ice_cream|bar|brewery|wine|cocktail|cafe|bakery/.test(
    p.types.join(" "),
  );
const text = (p: CandidatePlace) =>
  `${p.category} ${p.types.join(" ")} ${p.name}`.toLowerCase();

function relevance(
  p: CandidatePlace,
  req: PlanRequest,
  action = "",
  near?: { lat: number; lng: number },
) {
  const t = text(p);
  let s = 0;
  const note = voice[p.id.replace(/^gta-/, "")];
  for (const v of req.vibes)
    if (note ? note.vibes.includes(v) : vibeTypes[v]?.test(t)) s += 2.5;
  const a = action.toLowerCase();
  for (const [v, re] of Object.entries(vibeTypes))
    if (a.includes(v) && re.test(t)) s += 3;
  if (/cheaper|lower-priced|free/.test(a))
    s += (p.price.high ?? 99) === 0 ? 3 : -(p.price.high ?? 99) / 20;
  const want =
    a.match(/matching: (.+?)\./)?.[1] ??
    a.match(/ideally (.+?)\./)?.[1] ??
    a.match(/"(.+?)"/)?.[1];
  if (want)
    for (const w of want.split(/\W+/).filter((w) => w.length > 3))
      if (t.includes(w.replace(/s$/, ""))) s += 3;
  for (const [k, v] of Object.entries(req.affinity ?? {}))
    if (t.includes(k)) s += v;
  if (
    req.interests.includes("Food & drinks") &&
    (isMeal(p) || isSweetOrDrink(p))
  )
    s += 1;
  if (req.interests.includes("Arts & culture") && vibeTypes.artsy.test(t))
    s += 1;
  if (req.interests.includes("Outdoors") && vibeTypes.outdoorsy.test(t)) s += 1;
  if (req.interests.includes("Interactive fun") && vibeTypes.playful.test(t))
    s += 1;
  if (req.interests.includes("Nightlife") && /bar|brewery|cocktail/.test(t))
    s += 1;
  if (
    req.interests.includes("Relaxation") &&
    /caf[eé]|coffee|garden|conservatory|park|library|book|spa|tea/.test(t)
  )
    s += 1.5;
  // "Hidden gems" should not lead with the city's best-known sights.
  if (req.interests.includes("Hidden gems")) {
    if (/city square|landmark|tower|tourist/.test(t)) s -= 3;
    if (
      /alley|lane|mural|tiny|small|secret|hidden|local/.test(
        `${t} ${note?.date ?? ""}`.toLowerCase(),
      )
    )
      s += 1.5;
  }
  // Something named in the ask ("coffee", "a walk", "tacos") comes before the rest.
  const asked = req.prompt.toLowerCase();
  if (/coffee|caf[eé]/.test(asked) && /caf[eé]|coffee/.test(t)) s += 2.5;
  if (/\bwalk|stroll|wander/.test(asked) && vibeTypes.outdoorsy.test(t))
    s += 1.5;
  if (/\b(movie|film|cinema)s?\b/.test(asked) && /movie_theater|cinema/.test(t))
    s += 3;
  if (
    /\b(concert|gig|live music)s?\b/.test(asked) &&
    /concert|music|live/.test(t)
  )
    s += 2;
  if (/\b(comedy|stand-?up)\b/.test(asked) && /comedy/.test(t)) s += 3;
  if (
    /\b(vegetarian|vegan)\b/i.test(req.dietary ?? "") &&
    /steak|bbq|barbecue|smokehouse|burger|wings|fried chicken|rotisserie|charcuterie|seafood|oyster|fish|ramen|grill/.test(
      t,
    )
  )
    s -= 3;
  if (
    /\b(gluten|celiac|coeliac)/i.test(req.dietary ?? "") &&
    /ramen|udon|noodle|pizza|pasta|italian|dumpling|bakery|bagel|brewery/.test(
      t,
    )
  )
    s -= 3;
  if (
    /\bhalal\b/i.test(req.dietary ?? "") &&
    !/halal/.test(t) &&
    /ramen|pork|izakaya|charcuterie|bbq|barbecue|brewery|pub|beer|cocktail|bar\b/.test(
      t,
    )
  )
    s -= 3;
  // Prefer places close to the centre of the chosen area (or to kept stops on "less walking").
  s -= distance(p.point, near ?? req.area.center) / (near ? 500 : 1500);
  return s;
}

const titles: Record<string, string[]> = {
  romantic: [
    "Skyline & Slow Dinners",
    "Just the Two of Us",
    "Candlelight Detour",
  ],
  adventurous: [
    "Small Thrills, Big Night",
    "Say Yes to Everything",
    "Off the Usual Path",
  ],
  cozy: ["Warm Lights, Soft Plans", "Sweaters & Sweet Things", "The Cozy Loop"],
  cinematic: [
    "Main Character Evening",
    "Golden Hour Cut",
    "Scenes From the City",
  ],
  chill: ["Easy Does It", "Slow Lane", "No Rush Ramble"],
  lively: ["Loud, Bright & Ours", "Turn It Up", "The Good Kind of Busy"],
  artsy: ["Gallery Hours", "Colour Outside the Lines", "Muse Mode"],
  foodie: ["Eat Our Way Across Town", "Bite by Bite", "The Tasting Route"],
  outdoorsy: ["Fresh Air Detour", "Trails & Treats", "Out and About"],
  playful: ["Game Night, Upgraded", "Play Hooky", "Winner Buys Dessert"],
};

export function demoSelect(
  req: PlanRequest,
  candidates: CandidatePlace[],
  locked: { placeId: string; minutes: number; reason: string }[],
  action?: string,
  previousStops?: { placeId: string }[],
  crowd: Record<string, number> = {},
): Selection {
  const lockedIds = new Set(locked.map((l) => l.placeId));
  const previous = new Set((previousStops ?? []).map((s) => s.placeId));
  const anchors = candidates.filter((p) => lockedIds.has(p.id));
  const near =
    /very close/.test(action ?? "") && anchors.length
      ? {
          lat: anchors.reduce((n, p) => n + p.point.lat, 0) / anchors.length,
          lng: anchors.reduce((n, p) => n + p.point.lng, 0) / anchors.length,
        }
      : undefined;
  const pool = candidates
    .filter((p) => !lockedIds.has(p.id) && !(action && previous.has(p.id)))
    .sort(
      (a, b) =>
        relevance(b, req, action, near) +
        (crowd[b.id] ?? 0) * 2 -
        relevance(a, req, action, near) -
        (crowd[a.id] ?? 0) * 2,
    );
  const evening = Number(req.startTime.slice(0, 2)) >= 16;
  const target = action?.startsWith("Add")
    ? locked.length + 1
    : previousStops?.length
      ? Math.max(previousStops.length, locked.length + 1)
      : stopsFor(req);
  const chosen: CandidatePlace[] = [];
  const startMin =
    Number(req.startTime.slice(0, 2)) * 60 + Number(req.startTime.slice(3, 5));
  const allDark = startMin >= sunsetMinutes(req.date) - 30;
  // Words from what the person asked for ("we want games"), to honour over a soft budget.
  const askedFor = (
    (action ?? "").match(/"(.+?)"/)?.[1] ??
    (action ?? "").match(/matching: (.+?)\./)?.[1] ??
    ""
  )
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3)
    .map((w) => w.replace(/s$/, ""));
  const asked = (p: CandidatePlace) =>
    askedFor.some((w) => text(p).includes(w));
  const lockedPlaces = candidates.filter((p) => lockedIds.has(p.id));
  let meals = lockedPlaces.filter(isMeal).length;
  // Stay within the per-person budget across the whole outing (published upper range).
  // Free places always fit; unknown prices count as the whole budget.
  let spent = lockedPlaces.reduce((n, p) => n + (p.price.high ?? 0), 0);
  // Free-to-browse places (optional spend) cost their minimum; unknown prices cost the whole budget.
  // A listed range ("$30–$80") is budgeted at its middle, what a typical visit costs; planning
  // at the top end let one dinner use a whole evening's budget and left a one-stop plan.
  const cost = (p: CandidatePlace) =>
    p.price.optional
      ? (p.price.low ?? 0)
      : p.price.high == null
        ? // Live data often has no price at all; count a modest share so one unknown doesn't
          // crowd out the rest (the plan still says which prices are unknown).
          Math.min(req.budget * 0.15, 15)
        : p.price.low != null && p.price.low < p.price.high
          ? (p.price.low + p.price.high) / 2
          : p.price.high;
  // Evening outings of 3h+ reserve budget for one proper meal before anything else.
  // Outings that span a mealtime get a proper meal; a long day gets lunch and dinner.
  // "Coffee then a walk" names its food: no proper meal unless they ask for one.
  // So does a short outing built around one thing ("a movie after work"): a meal would
  // take the time the film needs.
  const said = req.prompt.toLowerCase();
  const mealSaid =
    /lunch|dinner|brunch|breakfast|\beat\b|meal|food|hungry/.test(said);
  const snackOnly =
    !mealSaid &&
    (/coffee|caf[eé]|dessert|ice cream|drinks?\b/.test(said) ||
      (req.duration < 150 &&
        /movie|film|cinema|show|concert|play\b|musical|museum|gallery|bowling|escape room|arcade/.test(
          said,
        )));
  const mealTarget = previousStops?.length
    ? Math.max(meals, 1)
    : Math.max(meals, snackOnly ? 0 : mealsFor(req));
  while (!previousStops?.length && meals < mealTarget) {
    const fits = (p: CandidatePlace, share: number) =>
      isMeal(p) &&
      !chosen.includes(p) &&
      !chosen.some((c) => c.category === p.category) &&
      spent + cost(p) <= req.budget * share;
    // Prefer a meal that leaves room for the rest of the outing; else the best that fits at all.
    const meal =
      pool.find((p) => fits(p, (meals + 0.65) / mealTarget)) ??
      pool.find((p) => fits(p, 1.1 * (meals + 1)));
    if (!meal) break;
    chosen.push(meal);
    meals++;
    spent += cost(meal);
  }
  for (const p of pool) {
    if (chosen.length + locked.length >= target) break;
    if (chosen.includes(p)) continue;
    if (
      cost(p) > 0 &&
      spent + cost(p) > req.budget * 1.1 &&
      chosen.length + locked.length >= 1 &&
      // An explicit "add dessert", or a place matching what they asked for, is the
      // person choosing to spend a little more; the plan shows the higher cost.
      !action?.startsWith("Add") &&
      !asked(p)
    )
      continue;
    if (isMeal(p) && meals >= mealTarget) continue; // meals only at mealtimes
    // A film or a show takes two hours. In a short outing it would be the whole plan, so
    // only add one when they asked for it.
    if (
      req.duration < 150 &&
      /movie_theater|cinema|performing_arts|theater/.test(p.types.join(" ")) &&
      !asked(p) &&
      !/movie|film|cinema|show|theat|play|concert|musical/.test(
        req.prompt.toLowerCase(),
      )
    )
      continue;
    // A park or walk only while it's light, unless they asked for the outdoors.
    if (allDark && isNature(p) && !req.vibes.includes("outdoorsy")) continue;
    if (
      [...chosen, ...lockedPlaces].some(
        (c) => c.category === p.category || sameActivity(c, p),
      )
    )
      continue; // no second escape room, or an arcade, next to the one they picked
    if (isMeal(p)) meals++;
    spent += cost(p);
    chosen.push(p);
  }
  // Natural arc: activity → meal → dessert/drinks.
  // Daytime: activity → meal → treat. Evening: dinner first, then activity, then drinks/dessert.
  const rank = (p: CandidatePlace) =>
    evening
      ? isMeal(p)
        ? 0
        : isSweetOrDrink(p)
          ? 2
          : 1
      : isMeal(p)
        ? 1
        : isSweetOrDrink(p)
          ? 2
          : 0;
  const fresh = chosen.sort((a, b) => rank(a) - rank(b));
  // "Romantic" titles ("Just the Two of Us") only suit a date.
  const vibe =
    req.vibes.find(
      (v) => v !== "romantic" || (req.companions ?? "partner") === "partner",
    ) ?? "chill";
  const evening17 = Number(req.startTime.slice(0, 2)) >= 17;
  const pool0 = titles[vibe] ?? titles.chill;
  // A daytime plan isn't a "night" (or a dinner, or candlelight).
  const daytime = pool0.filter((t) => !/night|dinner|candlelight/i.test(t));
  const options = evening17 ? pool0 : daytime.length ? daytime : titles.chill;
  // The options in one set differ by pace, so each pace takes its own title and two
  // options never share a name.
  const seed = { relaxed: 0, balanced: 1, packed: 2 }[req.pace] ?? 0;
  const title =
    options[
      (req.date.charCodeAt(9) + req.participants + seed) % options.length
    ];
  const who = {
    partner: "the two of you",
    friends: "your crew",
    solo: "you",
    family: "the family",
  }[req.companions ?? "partner"];
  const group = req.companions === "friends" || req.companions === "family";
  const reason = (p: CandidatePlace) => {
    const note = voice[p.id.replace(/^gta-/, "")];
    if (note) {
      const line = group ? note.crew : note.date;
      // The date lines speak to two people; a solo outing gets them for one.
      const own =
        req.companions === "solo"
          ? line
              .replace(/\b(Y|y)ou’ll both\b/g, "$1ou’ll")
              .replace(/\b(Y|y)ou both\b/g, "$1ou")
              .replace(/\bthe two of you\b/gi, "you")
              .replace(/,? then you play each other/, "")
          : line;
      return own.slice(0, 240);
    }
    const fit = req.vibes.find((v) => vibeTypes[v]?.test(text(p)));
    return `${p.category[0].toUpperCase()}${p.category.slice(1)} that gives ${who} something to do together${fit ? `, and it suits a ${fit} mood` : ""}.`;
  };
  const minutes = (p: CandidatePlace) =>
    /movie_theater|cinema|performing_arts|theater/.test(p.types.join(" "))
      ? 120
      : isMeal(p)
        ? 75
        : /museum|gallery|aquarium|castle|amusement|island/.test(text(p))
          ? 90
          : 50;
  // Keep previous order for kept stops; new stops fill the original gaps, then any remainder.
  const fresh2 = [...fresh];
  const ordered: Selection["stops"] = previousStops?.length
    ? [
        ...previousStops.flatMap((s) => {
          const l = locked.find((x) => x.placeId === s.placeId);
          if (l) return [l];
          const n = fresh2.shift();
          return n
            ? [{ placeId: n.id, minutes: minutes(n), reason: reason(n) }]
            : [];
        }),
        ...fresh2.map((p) => ({
          placeId: p.id,
          minutes: minutes(p),
          reason: reason(p),
        })),
      ]
    : // New plan built around anchors (e.g. a favourite): place them in the natural arc too.
      [...lockedPlaces, ...fresh]
        .sort((a, b) => rank(a) - rank(b))
        .map((p) => {
          const l = locked.find((x) => x.placeId === p.id);
          return l ?? { placeId: p.id, minutes: minutes(p), reason: reason(p) };
        });
  // Time-aware pass: swap any new stop that would be closed at its slot for one that is open.
  let cursor = 0;
  let start: ReturnType<typeof localStart> | undefined;
  try {
    start = localStart(req.date, req.startTime, req.location.timezone);
  } catch {}
  const used = new Set(ordered.map((s) => s.placeId));
  const byId = new Map(candidates.map((p) => [p.id, p]));
  const open = (p: CandidatePlace, at: number, mins: number) =>
    !start ||
    !hoursCheck(
      p,
      start.plus({ minutes: at }),
      start.plus({ minutes: at + mins }),
    ).closed;
  for (let i = 0; i < ordered.length; i++) {
    const s = ordered[i];
    const place = byId.get(s.placeId)!;
    if (!lockedIds.has(s.placeId) && !open(place, cursor, s.minutes)) {
      const others = ordered.reduce(
        (n, o, j) => (j === i ? n : n + cost(byId.get(o.placeId)!)),
        0,
      );
      const hasMeal = ordered.some(
        (o, j) => j !== i && isMeal(byId.get(o.placeId)!),
      );
      const alt = pool.find(
        (p) =>
          !used.has(p.id) &&
          (cost(p) <= cost(place) || others + cost(p) <= req.budget * 1.1) &&
          open(p, cursor, minutes(p)) &&
          !(isMeal(p) && hasMeal) &&
          // A replacement is no more of the same: not a second escape room next to the first.
          !ordered.some((o, j) => {
            const other = byId.get(o.placeId)!;
            return (
              j !== i &&
              (other.category === p.category || sameActivity(other, p))
            );
          }),
      );
      if (alt) {
        used.add(alt.id);
        ordered[i] = {
          placeId: alt.id,
          minutes: minutes(alt),
          reason: reason(alt),
        };
      } else if (ordered.length > 1) {
        // Nothing open fits this slot: a shorter honest plan beats a closed door.
        ordered.splice(i, 1);
        i--;
        continue;
      }
    }
    cursor += ordered[i].minutes + 15;
  }
  return {
    title,
    summary: summarise(
      ordered.map((o) => byId.get(o.placeId)!).filter(Boolean),
      req,
      who,
    ),
    stops: ordered.slice(0, 8),
  };
}

/** A short, natural overview of the night, in the planner's voice. */
function summarise(places: CandidatePlace[], req: PlanRequest, who: string) {
  const mood = req.vibes.length
    ? req.vibes.slice(0, 2).join(" and ")
    : "easygoing";
  const part =
    Number(req.startTime.slice(0, 2)) >= 17
      ? "evening"
      : Number(req.startTime.slice(0, 2)) >= 12
        ? "afternoon"
        : "morning";
  const article = /^[aeiou]/.test(mood) ? "An" : "A";
  // Order-free on purpose: the route optimiser may still reorder stops after selection.
  const meal = places.find(isMeal);
  const clean = (p: CandidatePlace) =>
    p.name.replace(/ \(.*\)$/, "").replace(/\.$/, "");
  const others = places.filter((p) => p !== meal).map(clean);
  const list =
    others.length > 1
      ? `${others.slice(0, -1).join(", ")} and ${others.at(-1)}`
      : (others[0] ?? "");
  const mealWord =
    part === "evening" ? "dinner" : part === "afternoon" ? "a bite" : "brunch";
  const route = meal
    ? `${list ? `${list}, with ${mealWord} at ${clean(meal)}` : `${mealWord[0].toUpperCase()}${mealWord.slice(1)} at ${clean(meal)}`}.`
    : `${list}.`;
  const free = places.every((p) => (p.price.high ?? 1) === 0);
  return `${article} ${mood} ${part} for ${who}. ${route}${free ? " It costs nothing." : ""}`.slice(
    0,
    350,
  );
}

/** The demo voice's pitch for a place the person picked themselves, if it has one. */
export function demoReason(
  placeId: string,
  req: Pick<PlanRequest, "companions">,
) {
  const note = voice[placeId.replace(/^gta-/, "")];
  if (!note) return undefined;
  const group = req.companions === "friends" || req.companions === "family";
  return (group ? note.crew : note.date).slice(0, 240);
}
