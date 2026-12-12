import { DateTime } from "luxon";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";
import { specificSearches } from "@/lib/wants";
import { GooglePlaces, providerCache } from "@/lib/providers/google";
import { request } from "./helpers";

const now = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const plan = (text: string) =>
  buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("round 14: searches for what was named", () => {
  it("finds the named things in the order they were said", () => {
    expect(specificSearches("i like museums and ramen")).toEqual([
      "museums",
      "ramen",
    ]);
    expect(specificSearches("dessert crawl in the evening")).toEqual([
      "dessert shops",
    ]);
    expect(specificSearches("rooftop drinks this saturday")).toEqual([
      "rooftop bars and patios",
    ]);
    expect(specificSearches("take my parents for korean food")).toEqual([
      "korean restaurants",
    ]);
  });
  it("leaves out what was ruled out", () => {
    expect(specificSearches("no movies, maybe karaoke")).toEqual(["karaoke"]);
    expect(specificSearches("brunch then bowling", { skipFood: true })).toEqual([
      "bowling",
    ]);
  });
  it("asks for nothing extra when nothing specific was named", () => {
    expect(specificSearches("something fun tonight")).toEqual([]);
  });
  it("puts the named search first, within four text searches", async () => {
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "test-key");
    providerCache.clear();
    const fetcher = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ places: [] }))),
      );
    vi.stubGlobal("fetch", fetcher);
    const r = request();
    r.prompt = "dessert crawl for 3 people";
    r.interests = ["Food & drinks", "Shopping"];
    await new GooglePlaces().search(r);
    const queries = fetcher.mock.calls
      .map((c) => JSON.parse(String(c[1].body ?? "{}")) as { textQuery?: string })
      .filter((b) => b.textQuery)
      .map((b) => b.textQuery);
    expect(queries[0]).toMatch(/^dessert shops near /);
    expect(queries.length).toBeLessThanOrEqual(4);
  });
});

describe("round 14: reading the ask", () => {
  it("hears plural museums and dishes as interests", () => {
    const r = plan("solo day off on wednesday, i like museums and ramen");
    expect(r.interests).toEqual(
      expect.arrayContaining(["Arts & culture", "Food & drinks"]),
    );
    expect(r.vibes).toContain("artsy");
  });
  it("reads 'slow paced' as an easy mood", () => {
    const r = plan("my grandparents are visiting, something slow paced");
    expect(r.vibes).toContain("chill");
    expect(r.pace).toBe("relaxed");
  });
  it("counts grandparents and you as three", () => {
    expect(plan("my grandparents are visiting, something slow paced").participants).toBe(3);
  });
  it("keeps a team lunch to one sit-down", () => {
    expect(plan("team lunch for 12 people near the eaton centre on thursday").duration).toBe(90);
    expect(plan("client dinner downtown friday").duration).toBe(150);
  });
  it("still lets a stated length win over a lunch break", () => {
    expect(plan("a 2 hour lunch break near bay street").duration).toBe(120);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
