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

describe("second round of everyday asks", () => {
  it("'tomorrow at 2' starts at 2 pm, and a little brother makes it a family outing for two", () => {
    const r = plan("something to do with my little brother tomorrow at 2");
    expect(r.date).toBe("2026-11-22");
    expect(r.startTime).toBe("14:00");
    expect(r.companions).toBe("family");
    expect(r.participants).toBe(2);
  });

  it("'at 8' is morning unless the words say evening, and a group size is never a time", () => {
    expect(plan("breakfast tomorrow at 8").startTime).toBe("08:00");
    expect(plan("drinks tomorrow at 8").startTime).toBe("20:00");
    expect(plan("dinner for 4 friends tomorrow").startTime).toBe("18:30");
  });

  it("a late lunch is mid-afternoon, not late at night", () => {
    expect(plan("late lunch and a museum tomorrow").startTime).toBe("14:00");
  });

  it("'after work' starts at 5:30, and '90 minutes' is the length", () => {
    const r = plan("quick 90 minute hang after work tomorrow");
    expect(r.startTime).toBe("17:30");
    expect(r.duration).toBe(90);
    expect(r.fixedLength).toBe(true);
  });

  it("a family day starts in the daytime", () => {
    expect(plan("family day tomorrow with grandparents").startTime).toBe("11:00");
  });

  it("'money isn't an issue' raises the budget", () => {
    expect(plan("anniversary, money isn't an issue").budget).toBeGreaterThan(plan("anniversary").budget);
  });
});

describe("what the outing is for", () => {
  it("a show, a concert or comedy counts as arts and culture", () => {
    for (const text of ["dinner and then a show", "a concert friday", "comedy night with friends"])
      expect(plan(text).interests, text).toContain("Arts & culture");
    expect(plan("play games with friends").interests).not.toContain("Arts & culture");
  });
});
