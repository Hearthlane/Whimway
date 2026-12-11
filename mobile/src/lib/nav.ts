import { router as expoRouter } from "expo-router";

// A double tap on a button that opens a screen would push it twice: the second copy sits
// on top and the person's taps reach the hidden one. Screens open once per tap burst.
let lastPush = 0;
const push: typeof expoRouter.push = (...args) => {
  const now = Date.now();
  if (now - lastPush < 600) return;
  lastPush = now;
  expoRouter.push(...args);
};

/**
 * expo-router's router, with pushes guarded against double taps. A proxy, not a copy:
 * expo-router fills its router in after the first render, so every other method must be
 * read from it at call time.
 */
export const router = new Proxy(expoRouter, {
  get: (target, key, receiver) => (key === "push" ? push : Reflect.get(target, key, receiver)),
});
