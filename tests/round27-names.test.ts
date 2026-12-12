import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { interpret } from "../lib/intent";
import { tidyPlaceName } from "../lib/providers/google";

const now = DateTime.fromISO("2026-12-12T10:00:00", { zone: "America/Toronto" });

describe("round 27: a date in plain words", () => {
  it.each([
    "A cosy Saturday evening date",
    "cozy date tonight",
    "a date downtown",
    "date ideas for saturday",
  ])("%s is an outing for two", (ask) => {
    const draft = interpret(ask, now);
    expect(draft.companions).toBe("partner");
    expect(draft.participants).toBe(2);
  });

  it("a calendar date is not a partner", () => {
    expect(interpret("pick a date for dinner with friends", now).companions).toBe("friends");
    expect(interpret("the date of the show is friday, dinner before", now).companions).toBeUndefined();
    expect(interpret("save the date: brunch for 6", now).companions).toBeUndefined();
    expect(interpret("something up to date and trendy", now).companions).toBeUndefined();
  });

  it("a lunch date with mom stays a family outing", () => {
    expect(interpret("taking my mom on a lunch date", now).companions).toBe("family");
  });
});

describe("round 27: place names as people say them", () => {
  it("drops branch suffixes", () => {
    expect(tidyPlaceName("INBLACK Escape Room - DOWNTOWN TORONTO - EATON")).toBe("INBLACK Escape Room");
    expect(tidyPlaceName("Café Landwer - Yonge St.")).toBe("Café Landwer");
    expect(tidyPlaceName("Bar Raval | Toronto")).toBe("Bar Raval");
  });
  it("keeps a short brand with its full name", () => {
    expect(tidyPlaceName("AGO - Art Gallery of Ontario")).toBe("AGO - Art Gallery of Ontario");
  });
  it("writes capitals as words but keeps initials", () => {
    expect(tidyPlaceName("THE KEG STEAKHOUSE + BAR")).toBe("The Keg Steakhouse + Bar");
    expect(tidyPlaceName("BBQ HOUSE & GRILL")).toBe("BBQ House & Grill");
    expect(tidyPlaceName("KFC")).toBe("KFC");
    expect(tidyPlaceName("Pai Northern Thai Kitchen")).toBe("Pai Northern Thai Kitchen");
  });
});
