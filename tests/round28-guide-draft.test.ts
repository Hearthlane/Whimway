import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../mobile/node_modules/react-native/index.js", () => ({ Platform: { OS: "web" } }));

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const draft = { person: "", seed: null, withIds: [], skip: ["who"], step: "food", answers: { who: "friends", day: 0 } };

async function freshPage() {
  vi.resetModules();
  return import("../mobile/src/lib/guideSeed");
}

describe("round 28: the guide survives a web reload", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", new MemoryStorage());
  });

  it("a reload picks up the saved answers", async () => {
    const before = await freshPage();
    before.saveGuideDraft(draft);
    const after = await freshPage();
    expect(after.takeGuideDraft("")?.step).toBe("food");
  });

  it("only the first guide of a page load restores, and not after the app opened one", async () => {
    const page = await freshPage();
    page.saveGuideDraft(draft);
    page.setGuideSeed(null);
    expect(page.takeGuideDraft("")).toBeNull();
    const reload = await freshPage();
    expect(reload.takeGuideDraft("")).not.toBeNull();
    expect(reload.takeGuideDraft("")).toBeNull();
  });

  it("forgets the answers once a plan is made, after two hours, or for another person", async () => {
    let page = await freshPage();
    page.saveGuideDraft(draft);
    page.clearGuideDraft();
    expect((await freshPage()).takeGuideDraft("")).toBeNull();

    page = await freshPage();
    page.saveGuideDraft(draft);
    expect((await freshPage()).takeGuideDraft("p1")).toBeNull();

    page = await freshPage();
    vi.spyOn(Date, "now").mockReturnValue(0);
    page.saveGuideDraft(draft);
    vi.spyOn(Date, "now").mockReturnValue(3 * 60 * 60 * 1000);
    expect((await freshPage()).takeGuideDraft("")).toBeNull();
    vi.restoreAllMocks();
  });
});
