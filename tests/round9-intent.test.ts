import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";
import { score } from "@/lib/planner";
import { gtaCatalog } from "@/lib/providers/gta-demo";

const now = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const plan = (text: string) => buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("round 9 asks", () => {
  it("'nothing fancy' lowers the budget instead of raising it", () => {
    const base = plan("dinner for two tomorrow at 8");
    const r = plan("low key dinner for two tomorrow at 8, nothing fancy");
    expect(r.budget).toBeLessThan(base.budget);
    expect(plan("somewhere fancy for dinner").budget).toBeGreaterThan(base.budget);
  });

  it("a bachelorette is a lively night out", () => {
    const r = plan("bachelorette night for 8 girls");
    expect(r.interests).toContain("Nightlife");
    expect(r.vibes).toContain("lively");
    expect(r.companions).toBe("friends");
  });

  it("climbing or skating is an active outing", () => {
    expect(plan("something active, we like climbing or skating").interests).toContain("Interactive fun");
  });

  it("bringing the dog means outdoors", () => {
    expect(plan("where can i take my dog on saturday").interests).toContain("Outdoors");
  });

  it("a first visit asks for the classic sights", () => {
    expect(plan("visiting toronto for the first time, show me the classics").interests).toContain("Arts & culture");
  });

  it("'after a concert' doesn't plan another concert", () => {
    const r = plan("late night food after a concert, around 11pm");
    expect(r.interests).not.toContain("Arts & culture");
    expect(r.interests).toContain("Food & drinks");
  });

  it("a vegan ask ranks a ramen bar lower", () => {
    const ramen = gtaCatalog.find((p) => /ramen/i.test(`${p.name} ${p.category}`))!;
    expect(score(ramen, { dietary: "vegan" })).toBeLessThan(score(ramen, { dietary: "" }));
  });
});
