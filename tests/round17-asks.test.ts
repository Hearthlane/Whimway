import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

const at = (iso: string) => DateTime.fromISO(iso, { zone: "America/Toronto" });
const plan = (text: string, iso = "2026-11-21T09:30") =>
  buildRequest(text, interpret(text, at(iso)), emptyProfile(), at(iso));

describe("round 17: a coffee", () => {
  it("plans a coffee as an hour and a half, soon", () => {
    const r = plan("meet halfway between north york and downtown for coffee");
    expect([r.date, r.startTime, r.duration]).toEqual(["2026-11-21", "10:30", 90]);
  });
  it("moves an evening coffee ask to tomorrow morning", () => {
    const r = plan("grab a coffee with a friend", "2026-11-21T19:00");
    expect([r.date, r.startTime]).toEqual(["2026-11-22", "10:00"]);
  });
  it("keeps a stated time and a longer outing", () => {
    expect(plan("coffee date at 3pm").startTime).toBe("15:00");
    expect(plan("grab a coffee then a walk").duration).toBe(240);
  });
});

describe("round 17: quiet and visitors", () => {
  it("reads 'she hates loud places' as calm", () => {
    expect(plan("midtown date night, she hates loud places").vibes).toContain("chill");
  });
  it("shows a visitor the city", () => {
    expect(
      plan("a friend is visiting from out of town this weekend, show them toronto").interests,
    ).toContain("Arts & culture");
  });
});
