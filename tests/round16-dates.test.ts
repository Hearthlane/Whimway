import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

const at = (iso: string) => DateTime.fromISO(iso, { zone: "America/Toronto" });
const plan = (text: string, iso = "2026-11-21T12:00") =>
  buildRequest(text, interpret(text, at(iso)), emptyProfile(), at(iso));

describe("round 16: holidays by name", () => {
  it("plans new year's eve from 8 pm to past midnight", () => {
    const r = plan("new year's eve party with friends");
    expect([r.date, r.startTime, r.duration]).toEqual(["2026-12-31", "20:00", 300]);
  });
  it("plans valentine's day dinner on February 14", () => {
    const r = plan("valentines day dinner");
    expect([r.date, r.startTime]).toEqual(["2027-02-14", "18:30"]);
  });
  it("puts halloween in the evening and christmas eve on the 24th", () => {
    expect(plan("halloween night out").date).toBe("2027-10-31");
    expect(plan("christmas eve brunch").date).toBe("2026-12-24");
  });
  it("plans a holiday asked about on the day for that day", () => {
    expect(plan("christmas day walk", "2026-12-25T09:00").date).toBe("2026-12-25");
  });
  it("doesn't treat christmas lights or a christmas market as christmas day", () => {
    expect(plan("christmas lights and hot chocolate").date).toBe("2026-11-21");
    expect(plan("christmas market saturday").date).toBe("2026-11-21");
  });
});

describe("round 16: days and meals that have passed", () => {
  it("reads 'lunch' at 4 pm as tomorrow's lunch", () => {
    const r = plan("lunch", "2026-11-21T16:00");
    expect([r.date, r.startTime]).toEqual(["2026-11-22", "13:00"]);
  });
  it("still plans 'lunch' at 11 am for today", () => {
    expect(plan("lunch", "2026-11-21T11:00").date).toBe("2026-11-21");
  });
  it("reads 'next weekend' on a Sunday as the weekend after", () => {
    expect(plan("next weekend hike", "2026-11-22T10:00").date).toBe("2026-11-28");
    expect(plan("next weekend hike", "2026-11-21T10:00").date).toBe("2026-11-28");
  });
  it("keeps 'this weekend' on a Saturday as today", () => {
    expect(plan("this weekend", "2026-11-21T12:00").date).toBe("2026-11-21");
  });
});
