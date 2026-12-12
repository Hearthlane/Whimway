import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { Planner } from "../lib/planner";
import {
  FixtureAI,
  FixturePlaces,
  FixtureRoutes,
} from "../lib/providers/fixtures";
import { buildRequest, interpret } from "../lib/intent";
import { emptyProfile } from "../lib/profile";
import { isEatery } from "../lib/guide";

const future = DateTime.now()
  .setZone("America/Toronto")
  .plus({ days: 3 })
  .set({ hour: 10, minute: 0 });
const ask = (prompt: string) =>
  buildRequest(
    prompt,
    interpret(prompt, future),
    { ...emptyProfile(), mode: "TRANSIT" as const },
    future,
  );
const planner = (r: ReturnType<typeof ask>) =>
  new Planner(new FixturePlaces(r), new FixtureRoutes(), new FixtureAI(), true);

describe("options in one set feel different", () => {
  for (const prompt of [
    "something to do with my little brother at 2",
    "dinner and then a show",
    "it's raining, keep everything indoors",
    "date night under $60, no bars",
  ])
    it(`never offers the same restaurant twice: ${prompt}`, async () => {
      const r = ask(prompt);
      const options = await planner(r).alternatives(r);
      expect(options.length).toBeGreaterThanOrEqual(2);
      const meals = options.flatMap((o) =>
        o.plan.stops.filter((s) => isEatery(s.place)).map((s) => s.placeId),
      );
      expect(new Set(meals).size).toBe(meals.length);
      // A "pack in more" option is never thinner than the ones before it.
      const full = options.find((o) => o.key === "full");
      if (full)
        for (const o of options)
          expect(full.plan.stops.length).toBeGreaterThanOrEqual(
            o.plan.stops.length,
          );
    });
});

describe("short outings", () => {
  it("leave a two-hour film out unless they asked for one", async () => {
    const r = ask("an hour and a half after work, something easy");
    const options = await planner(r).alternatives(r);
    expect(r.duration).toBe(90);
    // "Pack in more" may run longer than asked and says so; the others keep to the time.
    for (const o of options.filter((x) => x.key !== "full"))
      for (const s of o.plan.stops)
        expect(s.place.types.join(" ")).not.toMatch(/movie_theater|cinema/);
  });
  it("keep a film when they asked for one", async () => {
    const r = ask("a movie after work, 2 hours");
    const options = await planner(r).alternatives(r);
    expect(
      options.some((o) =>
        o.plan.stops.some((s) =>
          /movie_theater|cinema/.test(s.place.types.join(" ")),
        ),
      ),
    ).toBe(true);
  });
});
