import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";
import { areaByKey, findArea, findMidpoint } from "@/lib/areas";
import { distance } from "@/lib/geo";

const now = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const plan = (text: string) =>
  buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("round 15: meeting halfway", () => {
  it("plans around the middle of the two areas named", () => {
    const r = plan(
      "meet my friend halfway between yonge and eglinton and the beaches",
    );
    const midtown = areaByKey("midtown")!.center;
    const beaches = areaByKey("beaches")!.center;
    const a = distance(r.location.center, midtown);
    const b = distance(r.location.center, beaches);
    expect(Math.abs(a - b)).toBeLessThan(200);
    expect(r.location.name).toBe(
      "Halfway between Midtown (Yonge & Eglinton) and The Beaches",
    );
    expect(r.companions).toBe("friends");
    expect(r.participants).toBe(2);
  });
  it("works with names that hold 'and' themselves", () => {
    const m = findMidpoint("somewhere in the middle between yonge and sheppard and markham");
    expect(m?.key).toBe("between-north-york-markham");
  });
  it("leaves an ask with one area alone", () => {
    expect(findMidpoint("halfway through the day in leslieville")).toBeUndefined();
    expect(plan("dinner in markham").location.name).toBe("Markham & Unionville");
  });
});

describe("round 15: more neighbourhoods", () => {
  it("knows midtown and the beaches", () => {
    expect(findArea("brunch at yonge and eglinton")?.key).toBe("midtown");
    expect(findArea("a walk in the beaches")?.key).toBe("beaches");
  });
  it("doesn't take a day at the beach for the neighbourhood", () => {
    expect(findArea("a day at the beach")?.key).not.toBe("beaches");
  });
});

describe("round 15: one friend", () => {
  it("counts 'with a friend' as two friends", () => {
    const r = plan("coffee with a friend sunday");
    expect(r.companions).toBe("friends");
    expect(r.participants).toBe(2);
  });
});
