import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { interpret, buildRequest } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

const when = DateTime.fromISO("2026-12-14T12:00", { zone: "America/Toronto" });
const ask = (t: string) => buildRequest(t, interpret(t, when), emptyProfile(), when);

describe("Round 22: who is coming", () => {
  it("'for a group of 10' is ten people, not one", () => {
    expect(ask("something fun for a group of 10 on a budget")).toMatchObject({ participants: 10, companions: "friends" });
  });
  it("'for 3 hours' and 'for a couple hours' are lengths, not people", () => {
    expect(ask("dinner for 3 hours")).toMatchObject({ participants: 2, duration: 180 });
    expect(ask("for a couple hours").participants).toBe(2);
  });
  it("a group of teens or kids counts them", () => {
    expect(ask("teen birthday, 5 fourteen year olds, 3 hours")).toMatchObject({ participants: 5, companions: "friends", alcoholFree: true });
    expect(ask("6 eight year olds at a birthday")).toMatchObject({ participants: 7, companions: "family" });
  });
  it("'my son and 4 of his friends' is six people", () => {
    expect(ask("birthday for my son and 4 of his friends")).toMatchObject({ participants: 6, companions: "family" });
  });
  it("coworkers with no number is a small group", () => {
    expect(ask("after work drinks with coworkers").participants).toBe(4);
  });
  it("just you and your dog is a solo outing", () => {
    expect(ask("sunday morning coffee and a walk with my dog")).toMatchObject({ participants: 1, companions: "solo" });
    expect(ask("treat myself to a nice dinner").participants).toBe(1);
  });
});

describe("Round 22: money and newcomers", () => {
  it("'money's no object' raises the budget", () => {
    expect(ask("anniversary dinner, money's no object").budget).toBeGreaterThan(50);
  });
  it("someone new to the city gets the classics", () => {
    expect(ask("I just moved here, what should I see first").interests).toContain("Arts & culture");
  });
});

describe("Round 22: when it starts", () => {
  it("'after 7' is 7 in the evening", () => {
    expect(ask("this friday after 7")).toMatchObject({ date: "2026-12-18", startTime: "19:00" });
    expect(ask("saturday morning after 9").startTime).toBe("09:00");
  });
  it("a double date is four people and '8 girls' is eight", () => {
    expect(ask("double date")).toMatchObject({ participants: 4, companions: "friends" });
    expect(ask("bachelorette party, 8 girls")).toMatchObject({ participants: 8, companions: "friends" });
  });
  it("a morning workout then brunch starts in the morning", () => {
    expect(ask("morning workout then brunch")).toMatchObject({ date: "2026-12-15", startTime: "10:00" });
  });
  it("a study spot is just you, somewhere calm", () => {
    const r = ask("study spot with good coffee");
    expect(r).toMatchObject({ participants: 1, companions: "solo" });
    expect(r.vibes).toContain("chill");
  });
  it("sunset starts before the sun goes down", () => {
    const [h] = ask("sunset somewhere pretty").startTime.split(":").map(Number);
    expect(h).toBeGreaterThanOrEqual(15);
    expect(h).toBeLessThanOrEqual(16);
  });
  it("a bite before a game is short and done before the puck drops", () => {
    expect(ask("quick bite before a leafs game")).toMatchObject({ startTime: "17:00", duration: 105 });
  });
  it("'next week' is next week's Saturday", () => {
    expect(ask("my parents are visiting next week").date).toBe("2026-12-26");
  });
});
