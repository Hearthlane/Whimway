import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { interpret, buildRequest } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";
import { score } from "@/lib/planner";
import { gtaCatalog } from "@/lib/providers/gta-demo";

const when = DateTime.fromISO("2026-12-14T12:00", { zone: "America/Toronto" });
const ask = (t: string) => buildRequest(t, interpret(t, when), emptyProfile(), when);

describe("Round 24: plans that fit the occasion", () => {
  it("a big romantic night ranks a quick cheap counter lower", () => {
    const ramen = gtaCatalog.find((p) => /ramen/i.test(`${p.name} ${p.category}`))!;
    expect(score(ramen, { budget: 100, vibes: ["romantic"] })).toBeLessThan(
      score(ramen, { budget: 50, vibes: ["romantic"] }),
    );
  });
  it("an ordinary budget leaves restaurants alone", () => {
    const ramen = gtaCatalog.find((p) => /ramen/i.test(`${p.name} ${p.category}`))!;
    expect(score(ramen, { budget: 50 })).toBe(score(ramen, {}));
  });
  it("'on a budget' keeps it cheap", () => {
    expect(ask("something fun for a group of 10 on a budget").budget).toBeLessThan(50);
  });
});
