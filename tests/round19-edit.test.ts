import { describe, expect, it } from "vitest";
import { interpretEdit, type EditStop } from "@/lib/magic-edit";

const stop = (name: string, category: string, types: string[], priceHigh: number | null): EditStop => ({
  placeId: name,
  locked: false,
  name,
  category,
  types,
  priceHigh,
  travel: 800,
});
const night = [
  stop("Pai Northern Thai Kitchen", "thai restaurant", ["restaurant"], 40),
  stop("Bar Raval", "cocktail bar", ["bar"], 30),
  stop("Trinity Bellwoods Park", "park", ["park"], 0),
];
const req = {
  budget: 50,
  mode: "WALK" as const,
  duration: 240,
  vibes: [],
  indoorOnly: false,
  area: { center: { lat: 0, lng: 0 }, radius: 2000, locked: true },
} as never;
const edit = (text: string, stops = night) => interpretEdit(text, stops, req);

describe("Magic Edit round 19", () => {
  it("'make it kid friendly' swaps the bar and keeps bars out after", () => {
    expect(edit("make it kid friendly")).toMatchObject({
      kind: "replace",
      targets: [1],
      patch: { alcoholFree: true, companions: "family" },
    });
    expect(edit("we're bringing the kids")).toMatchObject({ targets: [1] });
  });
  it("'we're not drinking' swaps the bar", () => {
    expect(edit("we're not drinking tonight")).toMatchObject({ kind: "replace", targets: [1], patch: { alcoholFree: true } });
    expect(edit("no bars please")).toMatchObject({ kind: "replace", targets: [1] });
  });
  it("with no bar in the plan, there's nothing to change", () => {
    expect(edit("make it kid friendly", [night[0], night[2]]).kind).toBe("noop");
  });
  it("'more walking' adds a walk instead of swapping the park", () => {
    const op = edit("more walking please");
    expect(op.kind).toBe("add");
    expect(op.action).toMatch(/park, trail/);
  });
});
