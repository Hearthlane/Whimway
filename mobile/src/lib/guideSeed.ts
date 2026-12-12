import { Platform } from "react-native";
import type { PlanRequest } from "@shared/schema";

/**
 * What the home screen already knows when someone types their idea and taps Next: the
 * request it understood (who, when, budget, area) and their words. The guided planner
 * starts from this and asks only what is still open.
 */
export type GuideSeed = { request: PlanRequest; text: string };
let seed: GuideSeed | null = null;
// Set once this page load has opened a guide from inside the app: only a guide that opens
// first, straight from the address (a reload), picks up the saved answers.
let opened = false;
export function setGuideSeed(next: GuideSeed | null) {
  seed = next;
  opened = true;
}
export function guideSeed() {
  return seed;
}

/**
 * On the web, a reload mid-way through the guide used to start it over. The guide keeps its
 * answers for this browser tab (sessionStorage) for two hours, and forgets them once a plan
 * is made or the guide is closed.
 */
export type GuideDraft = {
  at: number;
  person: string;
  seed: GuideSeed | null;
  withIds: string[];
  skip: string[];
  step: string;
  answers: unknown;
};
const KEY = "whimway.guide.v1";
const MAX_AGE = 2 * 60 * 60 * 1000;
function tabStorage(): Storage | null {
  if (Platform.OS !== "web") return null;
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}
/** The saved guide for this reload, if there is one. Call once, when the guide opens. */
export function takeGuideDraft(person: string): GuideDraft | null {
  const first = !opened;
  opened = true;
  if (!first) return null;
  const store = tabStorage();
  try {
    const draft = JSON.parse(store?.getItem(KEY) ?? "null") as GuideDraft | null;
    if (!draft || typeof draft.at !== "number" || Date.now() - draft.at > MAX_AGE) return null;
    if (draft.person !== person || !draft.answers || typeof draft.step !== "string") return null;
    return draft;
  } catch {
    return null;
  }
}
export function saveGuideDraft(draft: Omit<GuideDraft, "at">) {
  try {
    tabStorage()?.setItem(KEY, JSON.stringify({ ...draft, at: Date.now() }));
  } catch {
    // Storage full or blocked: the guide still works, it just won't survive a reload.
  }
}
export function clearGuideDraft() {
  try {
    tabStorage()?.removeItem(KEY);
  } catch {
    // Nothing saved to forget.
  }
}
