import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

const now = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const parseIntent = (text: string) => interpret(text, now);
const plan = (text: string) =>
  buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("round 10: one person's own budget", () => {
  it("reads 'i have $20' as that person's own money", () => {
    expect(parseIntent("i have $20, something to do tonight").budget).toEqual({
      amount: 20,
      basis: "person",
    });
  });
  it("reads a solo budget per person", () => {
    expect(parseIntent("just me, about $30").budget?.basis).toBe("person");
  });
  it("still reads a couple's budget as a total", () => {
    expect(parseIntent("date night with my girlfriend, $80").budget).toEqual({
      amount: 80,
      basis: "total",
    });
  });
  it("plans 'i have $20' at $20 for that person", () => {
    expect(plan("i have $20, something to do tonight").budget).toBe(20);
  });
  it("keeps 'we have $50' as a total for two", () => {
    expect(parseIntent("we have $50 for the afternoon").budget?.basis).toBe(
      "total",
    );
  });
});

describe("round 10: who, when and halal", () => {
  it("counts 6 coworkers plus you", () => {
    const d = parseIntent("after work drinks with 6 coworkers on king west");
    expect(d.companions).toBe("friends");
    expect(d.participants).toBe(7);
  });
  it("makes a toddler a family outing with no bars", () => {
    const d = parseIntent("rainy day with a toddler");
    expect(d.companions).toBe("family");
    expect(d.alcoholFree).toBe(true);
  });
  it("starts a sunrise walk just before the sun comes up", () => {
    const d = parseIntent("sunrise walk then breakfast tomorrow");
    // Late November in Toronto: sunrise about 7:10, so be there by 6:45 or 7:00.
    expect(["06:45", "07:00"]).toContain(d.startTime);
  });
  it("reads 'a whole saturday' as a full day", () => {
    expect(parseIntent("a whole saturday in scarborough").duration).toBe(480);
  });
  it("ranks a halal kitchen above a pork-broth ramen bar", async () => {
    const { score } = await import("@/lib/planner");
    const req = { dietary: "halal" };
    const place = (name: string, category: string) =>
      ({
        name,
        category,
        types: [category],
        rating: 4.5,
        reviews: 1000,
        price: { low: 15, high: 25 },
      }) as never;
    expect(
      score(place("Paramount Fine Foods", "middle eastern restaurant"), req),
    ).toBeGreaterThan(score(place("Sansotei Ramen", "ramen restaurant"), req));
  });
});

describe("round 10: a pastry counts as food", () => {
  it("adds Food & drinks for 'grab a pastry'", () => {
    expect(
      parseIntent("quiet place to read and grab a pastry").interests,
    ).toContain("Food & drinks");
  });
});

describe("round 12: named interests and day outings", () => {
  it("reads anime as a shopping interest", () => {
    expect(
      parseIntent("teen-friendly saturday, they're 15 and into anime")
        .interests,
    ).toContain("Shopping");
  });
  it("plans a spa day in the daytime", () => {
    expect(
      Number(
        parseIntent("spa day vibes on saturday, relaxing").startTime!.slice(
          0,
          2,
        ),
      ),
    ).toBeLessThan(15);
  });
});

describe("round 13: lengths, headcounts, no-food and seasonal asks", () => {
  it("reads 'a 2 hour lunch break' as two hours", () => {
    expect(parseIntent("a 2 hour lunch break near bay street").duration).toBe(
      120,
    );
  });
  it("still reads '2-3 hours' from its first number", () => {
    expect(parseIntent("2-3 hours this afternoon").duration).toBe(120);
  });
  it("counts 2 adults and 3 kids as five", () => {
    expect(
      parseIntent("2 adults and 3 kids, saturday morning, under $100 total")
        .participants,
    ).toBe(5);
  });
  it("plans no meals for 'not food'", () => {
    const r = plan("something to do tonight that's not food");
    expect(r.skipFood).toBe(true);
    expect(r.interests).not.toContain("Food & drinks");
  });
  it("plans no meals when they already ate", () => {
    expect(plan("we already ate, something fun nearby").skipFood).toBe(true);
  });
  it("starts a date on a named day in the evening", () => {
    expect(
      parseIntent("date idea for this friday, she's vegetarian").startTime,
    ).toBe("18:30");
  });
  it("reads christmas lights and hot chocolate as an evening outdoors with a drink", () => {
    const d = parseIntent("christmas lights and hot chocolate");
    expect(d.interests).toEqual(
      expect.arrayContaining(["Outdoors", "Food & drinks"]),
    );
    expect(Number(d.startTime!.slice(0, 2))).toBeGreaterThanOrEqual(17);
  });
});
