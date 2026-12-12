import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { interpret, buildRequest } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

const when = DateTime.fromISO("2026-12-14T12:00", { zone: "America/Toronto" });
const ask = (t: string) => buildRequest(t, interpret(t, when), emptyProfile(), when);

describe("Round 23: everyday asks", () => {
  it("a game you're going to isn't a games outing", () => {
    expect(ask("quick bite before a leafs game").interests).not.toContain("Interactive fun");
  });
  it("dinner before the show at 8 starts about 6", () => {
    expect(ask("dinner before the show at 8")).toMatchObject({ startTime: "18:00", duration: 105 });
  });
  it("'nothing too expensive' keeps it cheap", () => {
    expect(ask("first date, nothing too expensive").budget).toBeLessThan(50);
  });
  it("girls' night is a few friends", () => {
    expect(ask("girls night tomorrow")).toMatchObject({ participants: 4, companions: "friends" });
  });
  it("you and your toddler are two people", () => {
    expect(ask("something to do with my 2 year old")).toMatchObject({ participants: 2, companions: "family" });
    expect(ask("rainy day with my toddler")).toMatchObject({ participants: 2, companions: "family", alcoholFree: true });
  });
  it("working from a café is a calm solo afternoon", () => {
    const r = ask("work from a cafe all afternoon");
    expect(r).toMatchObject({ participants: 1, companions: "solo" });
    expect(r.vibes).toContain("chill");
  });
  it("'something nerdy' finds games and comics", () => {
    expect(ask("something nerdy").interests).toEqual(expect.arrayContaining(["Interactive fun", "Shopping"]));
  });
  it("the west end is Queen West", () => {
    expect(ask("hidden gems in the west end").location.name).toBe("Queen West & Ossington");
  });
});
