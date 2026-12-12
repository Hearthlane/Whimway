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
const evening = [
  stop("Ripley's Aquarium", "aquarium", ["aquarium"], 50),
  stop("Pai Northern Thai Kitchen", "thai restaurant", ["restaurant"], 40),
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
const edit = (text: string) => interpretEdit(text, evening, req);

describe("Magic Edit changes the stop that was meant", () => {
  it("'no X' and 'I don't like X' change that stop, plurals included", () => {
    expect(edit("no aquarium")).toMatchObject({ kind: "replace", targets: [0] });
    expect(edit("i don't like aquariums")).toMatchObject({ kind: "replace", targets: [0] });
    expect(edit("not feeling the park")).toMatchObject({ kind: "replace", targets: [2] });
    expect(edit("i hate thai food")).toMatchObject({ kind: "replace", targets: [1] });
  });
  it("a dish or cuisine points at the meal", () => {
    expect(edit("we want ramen instead")).toMatchObject({ kind: "replace", targets: [1] });
    expect(edit("can we do pizza instead of thai")).toMatchObject({ kind: "replace", targets: [1] });
    expect(edit("swap thai for something vegetarian")).toMatchObject({ kind: "replace", targets: [1] });
  });
  it("what they said to keep stays", () => {
    const op = edit("don't change the restaurant, make it more romantic");
    expect(op.kind).toBe("replace");
    expect(op.targets).not.toContain(1);
    expect(edit("do not change the dinner").kind).toBe("noop");
  });
  it("'no more walking' brings stops closer instead of dropping the park", () => {
    expect(edit("no more walking").action).toMatch(/^Less walking/);
  });
});

describe("Magic Edit changes how they get around", () => {
  it("'we'll drive' keeps the stops and retimes the trips", () => {
    expect(edit("we'll drive")).toMatchObject({ kind: "reorder", order: [0, 1, 2], patch: { mode: "DRIVE" } });
    expect(edit("let's take the subway between stops").patch).toEqual({ mode: "TRANSIT" });
    expect(edit("we'll take an uber").patch).toEqual({ mode: "DRIVE" });
  });
  it("walking when they already walk changes nothing", () => {
    expect(edit("we're walking everywhere").kind).toBe("noop");
  });
  it("a travel change with a swap does both", () => {
    expect(edit("we'll drive and swap the park for a museum")).toMatchObject({
      kind: "replace",
      targets: [2],
      patch: { mode: "DRIVE" },
    });
  });
});
