import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { Planner } from "../lib/planner";
import { FixtureAI, FixturePlaces, FixtureRoutes } from "../lib/providers/fixtures";
import { buildRequest, interpret } from "../lib/intent";
import { emptyProfile } from "../lib/profile";
import { groupByKey } from "../lib/guide";

const future = DateTime.now().setZone("America/Toronto").plus({ days: 3 });
const base = () => ({
  ...buildRequest("", interpret("", future), { ...emptyProfile(), mode: "TRANSIT" as const }, future),
  date: future.toISODate()!,
  startTime: "14:30",
  companions: "friends" as const,
  participants: 4,
});
const planner = (r: ReturnType<typeof base>) =>
  new Planner(new FixturePlaces(r), new FixtureRoutes(), new FixtureAI(), true);

describe("round 29: something extra fits the budget", () => {
  it("when the picks leave room, the extra option stays inside the budget", async () => {
    const r = base();
    const food = (await planner(r).options(r, groupByKey("mexican")!)).places[0];
    const fun = (await planner(r).options(r, groupByKey("games")!)).places[0];
    const picks = (food.price.high ?? 0) + (fun.price.high ?? 0);
    const request = { ...r, budget: picks + 5, anchorPlaceIds: [food.id, fun.id], duration: 210 };
    const options = await planner(request).alternatives(request);
    const extra = options.find((o) => o.key === "extra");
    expect(extra).toBeDefined();
    expect(extra!.plan.stops.length).toBeGreaterThan(2);
    expect(extra!.plan.cost.high).toBeLessThanOrEqual(request.budget);
    expect(extra!.plan.issues.map((i) => i.code)).not.toContain("OVER_BUDGET");
  });

  it("options that go past the budget say so", async () => {
    const r = base();
    const food = (await planner(r).options(r, groupByKey("mexican")!)).places[0];
    const fun = (await planner(r).options(r, groupByKey("games")!)).places[0];
    const picks = (food.price.high ?? 0) + (fun.price.high ?? 0);
    const request = { ...r, budget: picks + 5, anchorPlaceIds: [food.id, fun.id], duration: 210 };
    for (const o of await planner(request).alternatives(request))
      if (o.plan.cost.high > request.budget)
        expect(o.plan.issues.map((i) => i.code)).toContain("OVER_BUDGET");
  });
});
