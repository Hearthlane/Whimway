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
const day = [
  stop("CN Tower", "observation deck", ["tourist_attraction"], 45),
  stop("Art Gallery of Ontario", "art museum", ["museum"], 30),
  stop("Kensington Market", "market", ["market"], 0),
  stop("Lee", "restaurant", ["restaurant"], 70),
];
const req = {
  budget: 50,
  mode: "WALK" as const,
  startTime: "12:00",
  duration: 300,
  vibes: [],
  indoorOnly: false,
  area: { center: { lat: 0, lng: 0 }, radius: 2000, locked: true },
} as never;
const edit = (text: string) => interpretEdit(text, day, req);

describe("Magic Edit round 21", () => {
  it("'make dinner earlier' moves the meal up one place", () => {
    expect(edit("make dinner earlier")).toMatchObject({ kind: "reorder", order: [0, 1, 3, 2] });
    expect(edit("can we eat earlier").order).toEqual([0, 1, 3, 2]);
    expect(edit("have the museum later").order).toEqual([0, 2, 1, 3]);
  });
  it("'make it earlier' moves the whole plan", () => {
    expect(edit("make it earlier").patch).toEqual({ startTime: "11:30" });
  });
  it("'swap the last two' swaps their order; with 'for' it replaces both", () => {
    expect(edit("swap the last two").order).toEqual([0, 1, 3, 2]);
    expect(edit("swap the last two for bars")).toMatchObject({ kind: "replace", targets: [2, 3] });
  });
  it("'less touristy' swaps the big attraction for a local favourite", () => {
    const op = edit("less touristy");
    expect(op).toMatchObject({ kind: "replace", targets: [0] });
    expect(op.action).toMatch(/local favourites/);
  });
});
