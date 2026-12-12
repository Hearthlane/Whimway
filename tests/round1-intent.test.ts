import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { buildRequest, interpret } from "@/lib/intent";
import { emptyProfile } from "@/lib/profile";

// A Saturday morning in Toronto.
const now = DateTime.fromISO("2026-11-21T09:30", { zone: "America/Toronto" });
const plan = (text: string) =>
  buildRequest(text, interpret(text, now), emptyProfile(), now);

describe("plain asks people really type", () => {
  it("'home by 4' with no start time works back from the end", () => {
    const r = plan("first date, coffee then a walk, home by 4");
    expect(r.date).toBe("2026-11-21");
    expect(r.startTime).toBe("13:00");
    expect(r.duration).toBe(180);
    expect(r.fixedLength).toBe(true);
    expect(r.interests).toContain("Outdoors");
  });

  it("'free things to do' means nothing is spent", () => {
    for (const text of ["free things to do downtown", "a date that costs nothing", "something for free this afternoon"]) {
      const r = plan(text);
      expect(r.budget, text).toBe(0);
      expect(r.hardBudget, text).toBe(true);
    }
  });

  it("'gluten-free' or 'alcohol-free' is not a free outing", () => {
    for (const text of ["gluten-free dinner with friends", "an alcohol-free evening", "free-spirited fun"]) {
      const r = plan(text);
      expect(r.budget, text).toBeGreaterThan(0);
      expect(r.hardBudget, text).toBe(false);
    }
  });

  it("calm words ask for an easy pace, busy words for a packed one", () => {
    expect(plan("something calm with my mom").pace).toBe("relaxed");
    expect(plan("a low-key afternoon").pace).toBe("relaxed");
    expect(plan("a packed day with friends").pace).toBe("packed");
    expect(plan("something fun").pace).toBe("balanced");
  });

  it("a quiet afternoon reading counts as relaxation", () => {
    expect(plan("quiet afternoon alone with a book").interests).toContain("Relaxation");
  });
});
