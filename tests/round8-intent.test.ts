import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

// A Saturday morning in Toronto.
const morning = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const plan = (text: string, now = morning) => buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("who's coming, from everyday words", () => {
  it("'just me and my roommate' is two friends, not a solo outing", () => {
    const r = plan("something chill tonight around 7, just me and my roommate");
    expect(r.companions).toBe("friends");
    expect(r.participants).toBe(2);
  });

  it("'just me' alone is still solo", () => {
    const r = plan("just me, something quiet this afternoon");
    expect(r.companions).toBe("solo");
    expect(r.participants).toBe(1);
  });

  it("'my parents' is a family of three", () => {
    const r = plan("take my parents out for dinner in north york, they like korean food");
    expect(r.companions).toBe("family");
    expect(r.participants).toBe(3);
  });

  it("a work team is a group, not a date", () => {
    for (const text of ["work team outing for 12 people, thursday afternoon", "team building for my coworkers", "lunch with colleagues"]) {
      const r = plan(text);
      expect(r.companions, text).toBe("friends");
    }
    expect(plan("work team outing for 12 people, thursday afternoon").participants).toBe(12);
  });

  it("a number of people with nobody named is a group", () => {
    expect(plan("something fun for 6 people").companions).toBe("friends");
  });

  it("a kids' party is a family outing with no bars", () => {
    const r = plan("kids birthday party ideas for 8 kids");
    expect(r.companions).toBe("family");
    expect(r.interests).not.toContain("Nightlife");
    expect(r.alcoholFree).toBe(true);
  });

  it("teenagers mean no bars", () => {
    const r = plan("teen-friendly saturday, they're 15 and into anime");
    expect(r.alcoholFree).toBe(true);
    expect(r.interests).not.toContain("Nightlife");
  });
});

describe("what kind of outing", () => {
  it("'cheap eats' and a 'food crawl' are about food", () => {
    expect(plan("cheap eats crawl, 3 places, under $30 total").interests).toContain("Food & drinks");
    expect(plan("a food crawl in chinatown").interests).toContain("Food & drinks");
  });

  it("views and a long walk are outdoors", () => {
    expect(plan("a long walk with good views and somewhere warm after").interests).toContain("Outdoors");
    expect(plan("somewhere scenic for sunset photos").interests).toContain("Outdoors");
  });
});

describe("a meal that's already over today moves to tomorrow", () => {
  const afternoon = DateTime.fromISO("2026-11-21T16:00", { zone: "America/Toronto" });
  it("'brunch' asked at 4 pm is tomorrow's brunch", () => {
    const r = plan("a gluten free brunch then shopping", afternoon);
    expect(r.date).toBe("2026-11-22");
    expect(r.startTime).toBe("11:00");
  });

  it("'brunch' asked at 11:30 starts soon today", () => {
    const r = plan("brunch with friends", DateTime.fromISO("2026-11-21T11:30", { zone: "America/Toronto" }));
    expect(r.date).toBe("2026-11-21");
  });

  it("'this evening' asked at 7 pm still starts soon today", () => {
    const r = plan("something this evening", DateTime.fromISO("2026-11-21T19:00", { zone: "America/Toronto" }));
    expect(r.date).toBe("2026-11-21");
  });
});

describe("gluten-free asks", () => {
  it("rank ramen, pizza and bakery kitchens below others", async () => {
    const { score } = await import("@/lib/planner");
    const { gtaCatalog } = await import("@/lib/providers/gta-demo");
    const ramen = gtaCatalog.find((p) => /ramen/i.test(`${p.name} ${p.category}`))!;
    expect(ramen).toBeDefined();
    const plain = score(ramen, { dietary: "" });
    const gf = score(ramen, { dietary: "gluten-free" });
    expect(gf).toBeLessThan(plain);
  });

  it("leaves a gluten-free brunch without a noodle bar in the demo", async () => {
    const { demoSelect, gtaCatalog } = await import("@/lib/providers/gta-demo");
    const r = plan("a gluten free brunch then shopping downtown");
    const picked = demoSelect(r, gtaCatalog, []).stops.map((st) => gtaCatalog.find((p) => p.id === st.placeId)!);
    expect(picked.length).toBeGreaterThan(0);
    for (const p of picked) expect(`${p.name} ${p.category}`).not.toMatch(/ramen|udon|noodle|pizza|bakery/i);
  });
});
