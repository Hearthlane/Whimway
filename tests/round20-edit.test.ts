import { describe, expect, it } from "vitest";
import { interpretEdit, type EditStop } from "@/lib/magic-edit";

const stop = (
  name: string,
  category: string,
  types: string[],
  priceHigh: number | null,
  wheelchair?: boolean,
): EditStop => ({ placeId: name, locked: false, name, category, types, priceHigh, travel: 800, wheelchair });
const day = [
  stop("Balzac's Coffee", "coffee shop", ["cafe"], 8),
  stop("Art Gallery of Ontario", "art museum", ["museum"], 30),
  stop("Kensington Market", "market", ["market"], 0),
  stop("Lee", "restaurant", ["restaurant"], 70),
];
const req = {
  budget: 50,
  mode: "WALK" as const,
  startTime: "12:00",
  dietary: "",
  accessibility: "",
  duration: 300,
  vibes: [],
  indoorOnly: false,
  area: { center: { lat: 0, lng: 0 }, radius: 2000, locked: true },
} as never;
const edit = (text: string, stops = day) => interpretEdit(text, stops, req);

describe("Magic Edit round 20: the stop they named", () => {
  it("'the market' is Kensington Market, not the coffee shop", () => {
    expect(edit("replace the market with shopping").targets).toEqual([2]);
  });
  it("initials name a place, and 'been to' or 'closed' swaps it", () => {
    expect(edit("been to the ago already")).toMatchObject({ kind: "replace", targets: [1] });
    expect(edit("we've been to kensington")).toMatchObject({ kind: "replace", targets: [2] });
    expect(edit("the museum is closed")).toMatchObject({ kind: "replace", targets: [1] });
  });
  it("'no museum, add karaoke' swaps rather than adds", () => {
    expect(edit("no museum, add karaoke")).toMatchObject({ kind: "replace", targets: [1] });
  });
  it("'start with lunch' and 'end with coffee' reorder", () => {
    expect(edit("start with lunch").order).toEqual([3, 0, 1, 2]);
    expect(edit("end with coffee").order).toEqual([1, 2, 3, 0]);
  });
});

describe("Magic Edit round 20: times", () => {
  it("moves the start without touching the stops", () => {
    expect(edit("start an hour later")).toMatchObject({ kind: "reorder", order: [0, 1, 2, 3], patch: { startTime: "13:00" } });
    expect(edit("push it back 30 minutes").patch).toEqual({ startTime: "12:30" });
    expect(edit("start at 1").patch).toEqual({ startTime: "13:00" });
    expect(edit("start at 12").kind).toBe("noop");
  });
  it("gives one stop more or less time", () => {
    expect(edit("more time at the market")).toMatchObject({ kind: "reorder", stretch: { index: 2, minutes: 30 } });
    expect(edit("an extra 45 minutes at the museum").stretch).toEqual({ index: 1, minutes: 45 });
    expect(edit("less time at the museum").stretch).toEqual({ index: 1, minutes: -30 });
  });
});

describe("Magic Edit round 20: needs", () => {
  it("'we already ate' drops the meal and keeps food out", () => {
    expect(edit("we already ate")).toMatchObject({ kind: "remove", targets: [3], patch: { skipFood: true } });
    expect(edit("we already had lunch, add dessert")).toMatchObject({ kind: "replace", targets: [3] });
  });
  it("'we're vegan' swaps the meal and keeps the need", () => {
    expect(edit("we're vegan")).toMatchObject({ kind: "replace", targets: [3], patch: { dietary: "vegan" } });
  });
  it("a budget amount sets the budget", () => {
    expect(edit("under $30").patch.budget).toBe(30);
    expect(edit("we only have $20 each").patch.budget).toBe(20);
    expect(edit("under $80").kind).toBe("noop");
  });
  it("'wheelchair friendly' swaps stops listed without a step-free entrance", () => {
    const stairs = [day[0], { ...day[1], wheelchair: false }, day[2], day[3]];
    expect(edit("wheelchair friendly", stairs)).toMatchObject({
      kind: "replace",
      targets: [1],
      patch: { accessibility: "wheelchair access" },
    });
    expect(edit("wheelchair friendly")).toMatchObject({ kind: "reorder", patch: { accessibility: "wheelchair access" } });
  });
});
