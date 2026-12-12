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
