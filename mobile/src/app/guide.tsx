import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { router } from "@/lib/nav";
import { DateTime } from "luxon";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeInLeft, FadeInRight, FadeOutLeft, FadeOutRight, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { defaultRadius } from "@shared/areas";
import { activities, cuisines, groupByKey, orderByTaste, readStated, type GuideGroup } from "@shared/guide";
import { buildRequest, describe, interpret } from "@shared/intent";
import { plansLeft } from "@shared/plus";
import { vibes as vibeKeys, type CandidatePlace, type PlanRequest, type Vibe } from "@shared/schema";
import { api } from "@/lib/api";
import { clearGuideDraft, guideSeed, saveGuideDraft, takeGuideDraft } from "@/lib/guideSeed";
import { companionCopy, modeCopy, money, vibeCopy } from "@/lib/copy";
import { useStore } from "@/lib/store";
import { guidePhotos } from "@/plan/guidePhotos";
import { PlaceImage } from "@/plan/PlaceImage";
import { Button, Chip, Icon, IconButton, Notice, Press, T, tap, type IconName } from "@/ui/kit";
import { color, font, motion, radius, shadow, space } from "@/ui/theme";

/**
 * Guided planning: plain questions instead of a text box. Who, when, food, something to do,
 * how you're getting around, then anything else you want to add in your own words.
 * Each answer narrows to real places you pick yourself.
 */
const ZONE = "America/Toronto";
type Option = CandidatePlace & { meters: number };
type Who = NonNullable<PlanRequest["companions"]>;
type Step = "who" | "when" | "food" | "cuisine" | "foodPlace" | "fun" | "kind" | "funPlace" | "travel" | "extras" | "review";
type Answers = {
  who: Who;
  day: number; // days from today
  time: string;
  food?: "meal" | "light" | "none" | "any";
  cuisine?: string;
  /** What the person typed when none of the tiles fit. */
  cuisineText?: string;
  foodPlace?: Option;
  fun?: "yes" | "none" | "any";
  kind?: string;
  kindText?: string;
  funPlace?: Option;
  mode: PlanRequest["mode"];
  mood: Vibe[];
  /** Per person. Undefined keeps the usual budget from the profile. */
  budget?: number;
  /** Minutes. Undefined keeps the length from the words or the usual for the time. */
  length?: number;
  /** How many people in total, when the person changed it. */
  size?: number;
  note: string;
};

const times: { time: string; label: string; hint: string; icon: IconName }[] = [
  { time: "10:00", label: "Morning", hint: "From 10, brunch or a day out", icon: "sunrise" },
  { time: "11:00", label: "Late morning", hint: "From 11", icon: "sunrise" },
  { time: "12:00", label: "Lunchtime", hint: "From noon", icon: "sun" },
  { time: "13:00", label: "Early afternoon", hint: "From 1", icon: "sun" },
  { time: "14:30", label: "Afternoon", hint: "From 2:30", icon: "coffee" },
  { time: "17:30", label: "Early evening", hint: "From 5:30", icon: "sunset" },
  { time: "18:30", label: "Evening", hint: "From 6:30", icon: "sunset" },
  { time: "20:30", label: "Late", hint: "From 8:30", icon: "moon" },
];
const budgets: { amount: number; label: string }[] = [
  { amount: 25, label: "Under $25" },
  { amount: 50, label: "Up to $50" },
  { amount: 100, label: "Up to $100" },
  { amount: 250, label: "No limit" },
];
const people: Record<Who, number> = { partner: 2, friends: 4, solo: 1, family: 4 };
const lengths: { minutes: number; label: string }[] = [
  { minutes: 120, label: "2 hours" },
  { minutes: 180, label: "3 hours" },
  { minutes: 240, label: "4 hours" },
  { minutes: 360, label: "Half day" },
  { minutes: 480, label: "Full day" },
  { minutes: 600, label: "10 hours" },
];
const interestFor: Record<string, PlanRequest["interests"][number]> = {
  games: "Interactive fun",
  shows: "Arts & culture",
  culture: "Arts & culture",
  sights: "Hidden gems",
  attractions: "Family",
  outdoors: "Outdoors",
  shopping: "Shopping",
  drinks: "Nightlife",
};
const km = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const flowFor = (a: Pick<Answers, "food" | "fun">, skip: ReadonlySet<Step> = new Set()): Step[] => {
  const f: Step[] = ["who", "when", "food"];
  if (a.food === "meal") f.push("cuisine", "foodPlace");
  if (a.food === "light") f.push("foodPlace");
  f.push("fun");
  if (a.fun === "yes") f.push("kind", "funPlace");
  f.push("travel", "extras", "review");
  // Questions the person's own words (or the home screen) already answered are not asked again.
  return f.filter((step) => !skip.has(step));
};

export default function Guide() {
  const store = useStore();
  const { profile } = store;
  const now = useMemo(() => DateTime.now().setZone(ZONE), []);
  const lateToday = now.hour >= 20;
  // Arriving from "just say it": start from what was understood and what the words state.
  // Arriving from a person on the home screen: plan with them, their favourites first.
  const { person: personId } = useLocalSearchParams<{ person?: string }>();
  // A reload on the web picks up where the person was.
  const [restored] = useState(() => takeGuideDraft(String(personId ?? "")));
  const [seed] = useState(() => guideSeed() ?? restored?.seed ?? null);
  // Several people can come along: the one tapped on Home, plus anyone added here.
  const [withIds, setWithIds] = useState<string[]>(() => restored?.withIds ?? (personId ? String(personId).split(",") : []));
  const coming = profile.people.filter((p) => withIds.includes(p.id));
  const person = coming[0];
  const likesOf = [...new Set(coming.flatMap((p) => p.likes))];
  const relationOf: Who = coming.some((p) => p.relation === "family")
    ? "family"
    : coming.length === 1 && coming[0].relation === "partner"
      ? "partner"
      : "friends";
  const [skip] = useState<ReadonlySet<Step>>(() => {
    if (restored) return new Set(restored.skip as Step[]);
    if (!seed) return new Set<Step>(person ? ["who"] : []);
    const stated = readStated(seed.text);
    const known: Step[] = ["who", "when", "travel", "extras"];
    if (stated.food) known.push("food");
    if (stated.cuisine) known.push("cuisine");
    if (stated.kind) known.push("fun", "kind");
    return new Set(known);
  });
  const [a, setA] = useState<Answers>(() => {
    if (restored) return restored.answers as Answers;
    const blank: Answers = { who: profile.companions, day: lateToday ? 1 : 0, time: lateToday || now.hour < 17 ? "18:30" : "20:30", mode: profile.mode, mood: [], note: "" };
    if (!seed) return person ? { ...blank, who: relationOf, note: coming.map((p) => p.note).filter(Boolean).join(". ") } : blank;
    const r = seed.request;
    const day = Math.max(0, Math.round(DateTime.fromISO(r.date, { zone: ZONE }).startOf("day").diff(now.startOf("day"), "days").days));
    return { ...blank, who: r.companions ?? profile.companions, day, time: r.startTime, mode: r.mode, mood: r.vibes, note: seed.text, ...readStated(seed.text) };
  });
  const [step, setStep] = useState<Step>(() => {
    const flow = flowFor(a, skip);
    const saved = restored?.step as Step | undefined;
    return saved && (flow.includes(saved) || saved === "review") ? saved : flow[0];
  });
  useEffect(() => {
    saveGuideDraft({ person: String(personId ?? ""), seed, withIds, skip: [...skip], step, answers: a });
  }, [personId, seed, withIds, skip, step, a]);
  const [dir, setDir] = useState<1 | -1>(1);
  const [typed, setTyped] = useState("");

  const flow = useMemo(() => flowFor(a, skip), [a, skip]);
  const index = Math.max(0, flow.indexOf(step));

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming((index + 1) / flow.length, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [index, flow.length, progress]);
  const bar = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  const go = (to: Step, d: 1 | -1 = 1) => {
    setDir(d);
    setTyped("");
    setStep(to);
  };
  // Single-choice questions move on by themselves, after the selection has had a beat to show.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const answer = (patch: Partial<Answers>, from: Step) => {
    tap("select");
    const merged = { ...a, ...patch };
    setA(merged);
    const f = flowFor(merged, skip);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(f.includes(from) ? (f[f.indexOf(from) + 1] ?? "review") : "review"), 240);
  };
  const forward = () => go(flow[index + 1] ?? "review");
  // A question reached from the summary's "Change" may not be in the shortened flow: return there.
  const back = () => (!flow.includes(step) ? go("review", -1) : index === 0 ? (router.canGoBack() ? router.back() : router.replace("/")) : go(flow[index - 1], -1));

  // The request these answers describe. Also used to look up places for each choice.
  const request = useMemo<PlanRequest>(() => {
    // Anything typed in "tell us more" is read for hints too (a budget, "indoors", a mood).
    const base = seed ? seed.request : buildRequest(a.note, interpret(a.note, now), profile, now);
    const chosen = [a.foodPlace, a.funPlace].filter(Boolean) as Option[];
    const interests = [
      ...(a.food && a.food !== "none" ? (["Food & drinks"] as const) : []),
      ...(a.kind && interestFor[a.kind] ? [interestFor[a.kind]] : []),
    ];
    const decided = (a.food === "none" || a.foodPlace) && (a.fun === "none" || a.funPlace);
    const cuisine = a.cuisine === "custom" ? a.cuisineText : a.cuisine ? groupByKey(a.cuisine)?.label.toLowerCase() : undefined;
    const kind = a.kind === "custom" ? a.kindText : a.kind ? groupByKey(a.kind)?.label.toLowerCase() : undefined;
    const picks = [a.food === "none" ? "no food" : cuisine ? `${cuisine} food` : a.food === "light" ? "coffee or dessert" : "", a.fun === "none" ? "" : (kind ?? "")].filter(Boolean).join(", ");
    return {
      ...base,
      companions: a.who,
      participants:
        a.size ??
        (seed && a.who === base.companions
          ? base.participants
          : coming.length && a.who !== "family"
            ? coming.length + 1
            : people[a.who]),
      date: now.plus({ days: a.day }).toISODate()!,
      startTime: a.time,
      mode: a.mode,
      area: seed && a.mode === base.mode ? base.area : { ...base.area, radius: defaultRadius(a.mode) },
      interests: interests.length ? [...new Set(interests)] : base.interests,
      vibes: a.mood.length ? a.mood : base.vibes,
      budget: a.budget ?? base.budget,
      budgetBasis: a.budget ? "person" : base.budgetBasis,
      skipFood: a.food === "none",
      anchorPlaceIds: chosen.map((p) => p.id),
      pace: decided ? "relaxed" : "balanced",
      // A length the person chose (or said) wins; otherwise sized to the picks.
      duration: a.length ?? (seed?.request.fixedLength ? base.duration : chosen.length === 2 ? 210 : decided ? 150 : 240),
      fixedLength: Boolean(a.length) || Boolean(seed?.request.fixedLength),
      prompt: [picks, a.note.trim()].filter(Boolean).join(". ").slice(0, 1500),
    };
  }, [a, now, profile, seed, coming.length]);

  // Places for the current "pick one" step.
  const group = step === "foodPlace" ? (a.food === "light" ? "sweet" : a.cuisine) : step === "funPlace" ? a.kind : undefined;
  const said = step === "foodPlace" ? a.cuisineText : step === "funPlace" ? a.kindText : undefined;
  const [options, setOptions] = useState<{ key: string; places: Option[]; widened: boolean; related?: boolean } | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState("");
  const lookup = `${group}|${group === "custom" ? said : ""}|${request.date}|${request.startTime}|${a.mode}`;
  useEffect(() => {
    if (!group) return;
    let live = true;
    void Promise.resolve().then(async () => {
      setFailed("");
      try {
        const res = await api<{ places: Option[]; widened: boolean; related?: boolean }>("guide/options", { request: { ...request, anchorPlaceIds: [] }, group, text: group === "custom" ? said : undefined, demo: store.demo });
        // Places known to fit the budget first, then ones with no published price, then the
        // rest; closest first within each.
        const fit = (p: Option) => (overBudget(p, request.budget) ? 2 : p.price.high == null ? 1 : 0);
        if (live) setOptions({ key: lookup, ...res, places: [...res.places].sort((x, y) => fit(x) - fit(y) || x.meters - y.meters) });
      } catch (e) {
        if (live) setFailed((e as Error).message || "Couldn’t load places.");
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup, attempt]);
  const places = options?.key === lookup ? options.places : null;

  const liked = useMemo(
    () => [ ...profile.favourites.map((f) => f.category ?? ""), ...Object.entries(profile.affinity).filter(([, v]) => v > 0).map(([k]) => k)],
    [profile],
  );
  // Their person's favourites lead, then the groups this user keeps choosing.
  const theirsFirst = (tiles: ReturnType<typeof orderByTaste>) => {
    const likes = likesOf;
    return [...tiles.filter((t) => likes.includes(t.key)).map((t) => ({ ...t, usual: true })), ...tiles.filter((t) => !likes.includes(t.key))];
  };
  const cuisineTiles = useMemo(() => theirsFirst(orderByTaste(cuisines, liked)), [liked, person]); // eslint-disable-line react-hooks/exhaustive-deps
  // No "Drinks" tile for anyone skipping alcohol, or a family outing.
  const noDrinks = request.alcoholFree || a.who === "family";
  const kindTiles = useMemo(() => theirsFirst(orderByTaste(activities.filter((g) => !(noDrinks && g.key === "drinks")), liked)), [liked, person, noDrinks]); // eslint-disable-line react-hooks/exhaustive-deps

  const build = () => {
    if (store.limits && plansLeft(profile) <= 0) return router.push({ pathname: "/plus", params: { reason: "limit" } });
    store.setPending(request);
    store.track("plan_requested", { words: a.note.trim().split(/\s+/).filter(Boolean).length, edited: 0, guided: true });
    clearGuideDraft();
    router.push("/options");
  };

  // Within the week a weekday is clear; further out it needs the date.
  const day = (d: number) => (d === 0 ? "Today" : d === 1 ? "Tomorrow" : now.plus({ days: d }).toFormat(d < 7 ? "cccc" : "ccc d LLL"));
  const named = (key?: string, text?: string) => (key === "custom" ? `“${text}”` : (groupByKey(key ?? "")?.label ?? ""));
  const titles: Record<Step, [string, string]> = {
    who: ["Who’s coming?", "This shapes the kind of places and how they’re described."],
    when: ["When are you heading out?", "Places are checked against their opening hours for this time."],
    food: ["Are you eating?", "If you’ve already eaten, the plan skips restaurants."],
    cuisine: ["What are you hungry for?", likesOf.length ? `${coming.map((p) => p.name).join(" & ")}’s favourites come first.` : liked.length ? "Your usual picks come first." : "Pick one, or type what you’re craving."],
    foodPlace: [a.food === "light" ? "Somewhere for coffee or dessert" : `${named(a.cuisine, a.cuisineText)} near you`, "Open at your time. In your budget first, then closest."],
    fun: ["Want something to do as well?", a.food === "none" ? "Since you’re not eating, pick what the outing is about." : "Before or after you eat."],
    kind: ["What sounds fun?", "Pick one, or type what you have in mind."],
    funPlace: [`${named(a.kind, a.kindText)} near you`, "Open at your time. In your budget first, then closest."],
    travel: ["How are you getting around?", "This sets how far apart the stops can be."],
    extras: ["Anything else?", "All optional. Skip it if you’re happy."],
    review: ["Here’s what you picked", "Next you’ll get a few different timetables to choose from."],
  };
  const extrasSummary = [a.mood.map((m) => vibeCopy[m].label).join(", "), a.budget ? budgets.find((b) => b.amount === a.budget)?.label : "", a.note.trim() ? `“${a.note.trim().slice(0, 40)}${a.note.trim().length > 40 ? "…" : ""}”` : ""].filter(Boolean).join(" · ");

  const [title, sub] = titles[step];
  const Enter = dir === 1 ? FadeInRight : FadeInLeft;
  const Exit = dir === 1 ? FadeOutLeft : FadeOutRight;
  const hasFooter = step === "review" || step === "extras";

  /** "None of these? Type it" under the tile grids. */
  const other = (kind: "cuisine" | "kind") => (
    <View style={s.other}>
      <T v="bodyStrong">Something else?</T>
      <View style={s.otherRow}>
        <TextInput
          testID={`guide-${kind}-text`}
          value={typed}
          onChangeText={setTyped}
          placeholder={kind === "cuisine" ? "Sushi, wings, bubble tea…" : "Bowling, a view, live comedy…"}
          placeholderTextColor={color.faint}
          accessibilityLabel={kind === "cuisine" ? "Type the food you want" : "Type what you want to do"}
          returnKeyType="search"
          maxLength={60}
          style={s.input}
          onSubmitEditing={() => typed.trim().length > 1 && answer(kind === "cuisine" ? { cuisine: "custom", cuisineText: typed.trim(), foodPlace: undefined } : { kind: "custom", kindText: typed.trim(), funPlace: undefined }, kind)}
        />
        <Press
          testID={`guide-${kind}-find`}
          accessibilityRole="button"
          accessibilityLabel="Find places"
          disabled={typed.trim().length < 2}
          onPress={() => answer(kind === "cuisine" ? { cuisine: "custom", cuisineText: typed.trim(), foodPlace: undefined } : { kind: "custom", kindText: typed.trim(), funPlace: undefined }, kind)}
          style={[s.find, typed.trim().length < 2 && { opacity: 0.35 }]}
        >
          <Icon name="arrow-right" size={20} tint={color.paper} />
        </Press>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={s.page}>
      <View style={s.top}>
        <IconButton icon="arrow-left" label="Back" onPress={back} />
        <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={`Question ${index + 1} of ${flow.length}`} accessibilityValue={{ min: 0, max: flow.length, now: index + 1 }}>
          <Animated.View style={[s.fill, bar]} />
        </View>
        <IconButton icon="x" label="Close" onPress={() => (clearGuideDraft(), router.replace("/"))} />
      </View>
      <Animated.View key={step} entering={Enter.duration(motion.standard).easing(Easing.out(Easing.cubic))} exiting={Exit.duration(motion.quick)} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[s.body, hasFooter && { paddingBottom: 140 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space.sm }}>
            {person ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                <View style={s.withPill} testID="planning-with">
                  <Icon name="users" size={13} />
                  <T v="smallStrong" style={{ fontSize: 13 }}>
                    Planning with {coming.map((p) => p.name).join(" & ")}
                  </T>
                </View>
                {step === "who" || index <= 1
                  ? profile.people
                      .filter((p) => !withIds.includes(p.id))
                      .slice(0, 6)
                      .map((p) => (
                        <Press key={p.id} testID={`guide-with-${p.id}`} accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} onPress={() => (tap("select"), setWithIds([...withIds, p.id]), setA((cur) => ({ ...cur, who: p.relation === "family" || relationOf === "family" ? "family" : "friends" })))} style={s.addWith}>
                          <Icon name="plus" size={12} />
                          <T v="smallStrong" style={{ fontSize: 13 }}>
                            {p.name}
                          </T>
                        </Press>
                      ))
                  : null}
              </View>
            ) : null}
            <T v="hero" accessibilityRole="header" aria-level={1} style={{ fontSize: 32, lineHeight: 35 }}>
              {title}
            </T>
            <T v="body" tone={color.muted}>
              {sub}
            </T>
          </View>
          {seed && index === 0 && step !== "review" ? (
            <Notice tone="mint" icon="check-circle">
              Got the who, when and budget from what you wrote. {flow.length > 2 ? "A few quick questions" : "One quick question"} so the plan isn’t guesswork.
            </Notice>
          ) : null}

          {step === "who" ? (
            <View style={{ gap: space.md }}>
              {(Object.keys(companionCopy) as Who[]).map((w) => (
                <Row key={w} testID={`guide-who-${w}`} icon={companionCopy[w].icon} label={w === "partner" ? "A date" : companionCopy[w].label} hint={companionCopy[w].hint} selected={a.who === w} onPress={() => answer({ who: w }, "who")} />
              ))}
            </View>
          ) : null}

          {step === "when" ? (
            <>
              <View style={s.days}>
                {Array.from({ length: 14 }, (_, d) => d).filter((d) => d > 0 || !lateToday).map((d) => (
                  <Press key={d} testID={`guide-day-${d}`} accessibilityRole="button" accessibilityState={{ selected: a.day === d }} onPress={() => (tap("select"), setA({ ...a, day: d }))} style={[s.day, a.day === d && s.dayOn]}>
                    <T v="smallStrong" tone={a.day === d ? color.paper : color.ink}>
                      {day(d)}
                    </T>
                  </Press>
                ))}
              </View>
              <T v="smallStrong" style={{ marginTop: space.sm }}>How long?</T>
              <View style={s.days}>
                {lengths.map((l) => (
                  <Press key={l.minutes} testID={`guide-length-${l.minutes}`} accessibilityRole="button" accessibilityState={{ selected: (a.length ?? request.duration) === l.minutes }} onPress={() => (tap("select"), setA({ ...a, length: l.minutes }))} style={[s.day, (a.length ?? request.duration) === l.minutes && s.dayOn]}>
                    <T v="smallStrong" tone={(a.length ?? request.duration) === l.minutes ? color.paper : color.ink}>
                      {l.label}
                    </T>
                  </Press>
                ))}
              </View>
              {a.who === "friends" || a.who === "family" ? (
                <View style={s.sizeRow}>
                  <T v="smallStrong" style={{ flex: 1 }}>
                    How many people, including you?
                  </T>
                  <Press testID="guide-size-minus" accessibilityRole="button" accessibilityLabel="Fewer people" onPress={() => setA({ ...a, size: Math.max(2, (a.size ?? request.participants) - 1) })} style={s.step}>
                    <Icon name="minus" size={16} />
                  </Press>
                  <T v="title" testID="guide-size" style={{ minWidth: 32, textAlign: "center" }}>
                    {a.size ?? request.participants}
                  </T>
                  <Press testID="guide-size-plus" accessibilityRole="button" accessibilityLabel="More people" onPress={() => setA({ ...a, size: Math.min(20, (a.size ?? request.participants) + 1) })} style={s.step}>
                    <Icon name="plus" size={16} />
                  </Press>
                </View>
              ) : null}
              <T v="smallStrong" style={{ marginTop: space.sm }}>Starting around</T>
              <View style={{ gap: space.md }}>
                {times
                  .filter((t) => a.day > 0 || Number(t.time.slice(0, 2)) > now.hour)
                  .map((t) => (
                    <Row key={t.time} testID={`guide-time-${t.time}`} icon={t.icon} label={t.label} hint={t.hint} selected={a.time === t.time} onPress={() => answer({ time: t.time }, "when")} />
                  ))}
              </View>
            </>
          ) : null}

          {step === "food" ? (
            <View style={{ gap: space.md }}>
              <Row testID="guide-food-meal" icon="coffee" label="Yes, a proper meal" hint="Choose what you’re hungry for" selected={a.food === "meal"} onPress={() => answer({ food: "meal" }, "food")} />
              <Row testID="guide-food-light" icon="gift" label="Just something light" hint="Coffee, dessert or a snack" selected={a.food === "light"} onPress={() => answer({ food: "light", cuisine: undefined, foodPlace: undefined }, "food")} />
              <Row testID="guide-food-none" icon="slash" label="No, we’ve eaten" hint="Leave restaurants out" selected={a.food === "none"} onPress={() => answer({ food: "none", cuisine: undefined, foodPlace: undefined, fun: a.fun === "none" ? undefined : a.fun }, "food")} />
              <Row testID="guide-food-any" icon="shuffle" label="Not sure, you decide" hint="Whimway adds food if it suits the time" selected={a.food === "any"} onPress={() => answer({ food: "any", cuisine: undefined, foodPlace: undefined }, "food")} />
            </View>
          ) : null}

          {step === "cuisine" ? (
            <>
              <Tiles usualLabel={coming.length ? `${coming[0].name} likes` : undefined} prefix="guide-cuisine" groups={cuisineTiles} value={a.cuisine} onPick={(key) => answer({ cuisine: key, cuisineText: undefined, foodPlace: undefined }, "cuisine")} />
              {other("cuisine")}
            </>
          ) : null}

          {step === "foodPlace" ? (
            <Places
              group={group}
              failed={failed}
              places={places}
              widened={Boolean(options?.widened)}
              said={said}
              related={Boolean(options?.related)}
              all={expanded === lookup}
              onMore={() => setExpanded(lookup)}
              onRetry={() => setAttempt((n) => n + 1)}
              onBack={back}
              prefix="guide-food-place"
              budget={request.budget}
              value={a.foodPlace}
              onPick={(p) => answer({ foodPlace: p }, "foodPlace")}
              onSkip={() => answer({ foodPlace: places?.[0] }, "foodPlace")}
            />
          ) : null}

          {step === "fun" ? (
            <View style={{ gap: space.md }}>
              <Row testID="guide-fun-yes" icon="zap" label="Yes, let me choose" hint="Games, a show, art, a walk" selected={a.fun === "yes"} onPress={() => answer({ fun: "yes" }, "fun")} />
              {a.food === "none" ? null : <Row testID="guide-fun-none" icon="slash" label="No, just the food" hint="Keep it short" selected={a.fun === "none"} onPress={() => answer({ fun: "none", kind: undefined, funPlace: undefined }, "fun")} />}
              <Row testID="guide-fun-any" icon="shuffle" label="Surprise me" hint="Whimway picks something that fits" selected={a.fun === "any"} onPress={() => answer({ fun: "any", kind: undefined, funPlace: undefined }, "fun")} />
            </View>
          ) : null}

          {step === "kind" ? (
            <>
              <Tiles usualLabel={coming.length ? `${coming[0].name} likes` : undefined} prefix="guide-kind" groups={kindTiles} value={a.kind} onPick={(key) => answer({ kind: key, kindText: undefined, funPlace: undefined }, "kind")} />
              {other("kind")}
            </>
          ) : null}

          {step === "funPlace" ? (
            <Places
              group={group}
              failed={failed}
              places={places}
              widened={Boolean(options?.widened)}
              said={said}
              related={Boolean(options?.related)}
              all={expanded === lookup}
              onMore={() => setExpanded(lookup)}
              onRetry={() => setAttempt((n) => n + 1)}
              onBack={back}
              prefix="guide-fun-place"
              budget={request.budget}
              value={a.funPlace}
              onPick={(p) => answer({ funPlace: p }, "funPlace")}
              onSkip={() => answer({ funPlace: places?.[0] }, "funPlace")}
            />
          ) : null}

          {step === "travel" ? (
            <View style={{ gap: space.md }}>
              {(["WALK", "TRANSIT", "DRIVE"] as const).map((m) => (
                <Row
                  key={m}
                  testID={`guide-mode-${m}`}
                  icon={modeCopy[m].icon}
                  label={m === "WALK" ? "On foot" : m === "TRANSIT" ? "TTC or transit" : "By car"}
                  hint={m === "WALK" ? "Stops within a short walk" : m === "TRANSIT" ? "Stops a short ride apart" : "Stops can be farther apart"}
                  selected={a.mode === m}
                  onPress={() => answer({ mode: m }, "travel")}
                />
              ))}
            </View>
          ) : null}

          {step === "extras" ? (
            <>
              <View style={{ gap: space.md }}>
                <T v="heading">What’s the mood?</T>
                <View style={s.chips}>
                  {vibeKeys.map((v) => (
                    <Chip
                      key={v}
                      testID={`guide-mood-${v}`}
                      icon={vibeCopy[v].icon}
                      label={vibeCopy[v].label}
                      selected={a.mood.includes(v)}
                      onPress={() => setA({ ...a, mood: a.mood.includes(v) ? a.mood.filter((m) => m !== v) : [...a.mood, v].slice(-3) })}
                    />
                  ))}
                </View>
              </View>
              <View style={{ gap: space.md }}>
                <T v="heading">Budget for each person</T>
                <View style={s.chips}>
                  {budgets.map((b) => (
                    <Chip key={b.amount} testID={`guide-budget-${b.amount}`} label={b.label} selected={a.budget === b.amount} onPress={() => setA({ ...a, budget: a.budget === b.amount ? undefined : b.amount })} />
                  ))}
                </View>
              </View>
              <View style={{ gap: space.md }}>
                <T v="heading">Tell us more</T>
                <TextInput
                  testID="guide-note"
                  value={a.note}
                  onChangeText={(note) => setA({ ...a, note })}
                  multiline
                  maxLength={400}
                  placeholder="It’s a birthday. Somewhere quiet, nothing with stairs, and home by 10."
                  placeholderTextColor={color.faint}
                  accessibilityLabel="Anything else we should know"
                  style={[s.input, s.note]}
                />
              </View>
            </>
          ) : null}

          {step === "review" ? (
            <View style={s.summary}>
              <Line icon={companionCopy[a.who].icon} label="Who" value={`${coming.length ? `You, ${coming.map((p) => p.name).join(" & ")}` : a.who === "partner" ? "A date" : companionCopy[a.who].label} · ${request.participants} ${request.participants === 1 ? "person" : "people"}`} onPress={() => go(skip.has("who") ? "when" : "who", -1)} />
              {describe(request).needs ? (
                <Line icon="check-circle" label="Needs" value={`${describe(request).needs}. Noted for every stop; confirm with venues.`} onPress={() => router.push({ pathname: "/profile", params: { edit: "1" } })} />
              ) : null}
              <Line icon="calendar" label="When" value={`${day(a.day)}, ${DateTime.fromFormat(a.time, "HH:mm").toFormat("h:mm a")}–${DateTime.fromFormat(a.time, "HH:mm").plus({ minutes: request.duration }).toFormat("h:mm a")}`} onPress={() => go("when", -1)} />
              <Line
                icon="coffee"
                label="Food"
                value={a.food === "none" ? "Not eating" : a.foodPlace ? a.foodPlace.name : a.food === "any" ? "Whimway decides" : "Something that fits"}
                onPress={() => go(a.food === "meal" || a.food === "light" ? "foodPlace" : "food", -1)}
              />
              <Line icon="zap" label="Something to do" value={a.fun === "none" ? "Just the food" : a.funPlace ? a.funPlace.name : "Whimway picks"} onPress={() => go(a.fun === "yes" ? "funPlace" : "fun", -1)} />
              <Line icon={modeCopy[a.mode].icon} label="Getting around" value={a.mode === "WALK" ? "On foot" : a.mode === "TRANSIT" ? "TTC or transit" : "By car"} onPress={() => go("travel", -1)} />
              <Line icon="edit-3" label="Anything else" value={extrasSummary || "Nothing added"} onPress={() => go("extras", -1)} last />
            </View>
          ) : null}
        </ScrollView>
      </Animated.View>
      {hasFooter ? (
        <Animated.View key={step} entering={FadeInDown.delay(180).duration(240)} style={s.footer}>
          {step === "extras" ? <Button testID="guide-extras-next" size="lg" kind="dark" label={extrasSummary ? "Continue" : "Skip"} onPress={forward} /> : <Button testID="guide-build" size="lg" label="Show me options" onPress={build} />}
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

function Row({ icon, label, hint, selected, onPress, testID }: { icon: IconName; label: string; hint?: string; selected?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Press testID={testID} accessibilityRole="button" accessibilityState={{ selected }} scaleTo={0.98} onPress={onPress} style={[s.row, selected && s.rowOn]}>
      <View style={[s.rowIcon, selected && { backgroundColor: color.coral }]}>
        <Icon name={icon} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong" style={{ fontSize: 17 }}>
          {label}
        </T>
        {hint ? (
          <T v="small" tone={color.muted}>
            {hint}
          </T>
        ) : null}
      </View>
      {selected ? (
        <Animated.View entering={ZoomIn.duration(180)} style={s.check}>
          <Icon name="check" size={14} tint={color.paper} />
        </Animated.View>
      ) : null}
    </Press>
  );
}

function Tiles({ groups, value, onPick, prefix, usualLabel = "Your usual" }: { groups: (GuideGroup & { usual: boolean })[]; value?: string; onPick: (key: string) => void; prefix: string; usualLabel?: string }) {
  return (
    <View style={s.grid}>
      {groups.map((g, i) => {
        const on = value === g.key;
        return (
          <Animated.View key={g.key} entering={FadeInDown.delay(60 + i * 40).duration(240)} style={s.cell}>
            <Press testID={`${prefix}-${g.key}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${g.label}. ${g.hint}`} scaleTo={0.96} onPress={() => onPick(g.key)} style={[s.tile, on && s.tileOn]}>
              <View>
                {guidePhotos[g.key] ? (
                  <Image source={guidePhotos[g.key]} style={s.tilePhoto} contentFit="cover" transition={200} accessibilityIgnoresInvertColors alt="" accessibilityLabel="" accessible={false} />
                ) : (
                  <View style={[s.tilePhoto, s.tilePlain]}>
                    <T v="title" tone={color.inkSoft} numberOfLines={1}>
                      {g.label}
                    </T>
                  </View>
                )}
                {g.usual ? (
                  <View style={s.usual}>
                    <T v="smallStrong" style={{ fontSize: 13 }}>
                      {usualLabel}
                    </T>
                  </View>
                ) : null}
                {on ? (
                  <Animated.View entering={ZoomIn.duration(180)} style={[s.check, s.tileCheck]}>
                    <Icon name="check" size={14} tint={color.paper} />
                  </Animated.View>
                ) : null}
              </View>
              <View style={{ padding: space.md, gap: 2 }}>
                <T v="bodyStrong">{g.label}</T>
                <T v="small" tone={color.muted} numberOfLines={2}>
                  {g.hint}
                </T>
              </View>
            </Press>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** A place whose published range goes above the per-person budget. */
const overBudget = (p: Option, budget: number) => p.price.high != null && p.price.high > budget;

function Places({
  budget,
  value,
  onPick,
  onSkip,
  prefix,
  failed,
  places,
  widened,
  onRetry,
  onBack,
  group,
  all,
  onMore,
  said,
  related,
}: {
  budget: number;
  said?: string;
  related?: boolean;
  group?: string;
  value?: Option;
  onPick: (p: Option) => void;
  onSkip: () => void;
  prefix: string;
  failed: string;
  places: Option[] | null;
  widened: boolean;
  onRetry: () => void;
  onBack: () => void;
  all: boolean;
  onMore: () => void;
}) {
  if (failed)
    return (
      <View style={{ gap: space.md }}>
        <Notice tone="coral" icon="wifi-off">
          {failed}
        </Notice>
        <Button kind="soft" label="Try again" icon="refresh-cw" onPress={onRetry} />
      </View>
    );
  if (!places)
    return (
      <View style={{ gap: space.md }} role="progressbar" aria-busy accessibilityLabel="Finding places">
        {[0, 1, 2].map((i) => (
          <Animated.View key={i} entering={FadeIn.delay(i * 90).duration(300)} style={s.skeleton} />
        ))}
      </View>
    );
  if (!places.length)
    return (
      <View style={{ gap: space.md }}>
        <Notice icon="info">{said ? `We couldn’t find “${said}” open around then. Go back to try other words or pick a tile, or let Whimway choose.` : "Nothing like that is open at that time. Go back to pick something else, or let Whimway choose."}</Notice>
        <Button kind="dark" label="Choose something else" onPress={onBack} testID={`${prefix}-back`} />
        <Button kind="soft" label="Let Whimway choose" onPress={onSkip} />
      </View>
    );
  const shown = all ? places : places.slice(0, 4);
  return (
    <View style={{ gap: space.md }}>
      {related && said ? <Notice icon="info">{`No exact match for “${said}” nearby. These are the closest kinds of places we found.`}</Notice> : null}
      {widened && places[0].meters > 4000 ? <Notice icon="map">{`Nothing close by, so these are farther out: the nearest is ${km(places[0].meters)} away.`}</Notice> : null}
      {shown.map((p, i) => {
        const on = value?.id === p.id;
        return (
          <Animated.View key={p.id} entering={FadeInDown.delay((i % 4) * 60).duration(240)}>
            <Press testID={`${prefix}-${i}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${p.name}, ${p.category}, ${km(p.meters)} away${overBudget(p, budget) ? ", over your budget" : ""}`} scaleTo={0.98} onPress={() => onPick(p)} style={[s.place, on && s.rowOn]}>
              <PlaceImage place={p} chosen={group} style={s.placePhoto} />
              <View style={{ flex: 1, gap: 3 }}>
                <T v="bodyStrong" numberOfLines={1} style={{ fontSize: 16 }}>
                  {p.name}
                </T>
                <T v="small" tone={color.muted} numberOfLines={1}>
                  {cap(p.category)}
                </T>
                <View style={s.facts}>
                  <T v="smallStrong">{km(p.meters)}</T>
                  <View style={s.dot} />
                  <T v="smallStrong" tone={overBudget(p, budget) ? color.danger : undefined}>
                    {p.price.high == null ? "Price varies" : p.price.high === 0 ? "Free" : `${money(p.price.low ?? 0, p.price.currency)}–${money(p.price.high, p.price.currency)}`}
                  </T>
                  {p.rating ? (
                    <>
                      <View style={s.dot} />
                      <Icon name="star" size={12} tint={color.warning} />
                      <T v="smallStrong">{p.rating.toFixed(1)}</T>
                    </>
                  ) : null}
                </View>
                {overBudget(p, budget) ? (
                  <T v="small" tone={color.danger}>
                    {`Over your budget (${money(budget, p.price.currency)} each)`}
                  </T>
                ) : null}
              </View>
              {on ? (
                <Animated.View entering={ZoomIn.duration(180)} style={s.check}>
                  <Icon name="check" size={14} tint={color.paper} />
                </Animated.View>
              ) : null}
            </Press>
          </Animated.View>
        );
      })}
      {!all && places.length > 4 ? <Button kind="soft" label={`Show ${places.length - 4} more`} icon="chevron-down" onPress={onMore} testID={`${prefix}-more`} /> : null}
      <Press accessibilityRole="button" onPress={onSkip} style={s.skip} testID={`${prefix}-any`}>
        <T v="smallStrong" tone={color.coralText}>
          I don’t mind, pick for me
        </T>
      </Press>
      {places.some((p) => !p.photos[0]) ? (
        <T v="small" tone={color.faint} style={{ textAlign: "center" }}>
          Photos show the kind of place, not the venue itself.
        </T>
      ) : null}
    </View>
  );
}

function Line({ icon, label, value, onPress, last }: { icon: IconName; label: string; value: string; onPress: () => void; last?: boolean }) {
  return (
    <Press accessibilityRole="button" scaleTo={0.99} onPress={onPress} style={[s.line, last && { borderBottomWidth: 0 }]}>
      <Icon name={icon} size={18} tint={color.muted} />
      <View style={{ flex: 1 }}>
        <T v="small" tone={color.muted}>
          {label}
        </T>
        <T v="bodyStrong" numberOfLines={1}>
          {value}
        </T>
      </View>
      <T v="smallStrong" tone={color.coralText}>
        Change
      </T>
    </Press>
  );
}

const s = StyleSheet.create({
  addWith: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper },
  sizeRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  step: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  tilePlain: { backgroundColor: color.lavenderTint, alignItems: "center", justifyContent: "center" },
  withPill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: color.coralTint },
  page: { flex: 1, backgroundColor: color.canvas },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: color.line, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: color.ink },
  body: { padding: space.xl, paddingTop: space.lg, gap: space.xl, maxWidth: 560, width: "100%", alignSelf: "center", paddingBottom: space.xxxl },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 72, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line },
  rowOn: { borderColor: color.ink, ...shadow.card },
  rowIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.canvas, alignItems: "center", justifyContent: "center" },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" },
  days: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  day: { paddingHorizontal: space.lg, minHeight: 40, borderRadius: radius.pill, justifyContent: "center", backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line },
  dayOn: { backgroundColor: color.ink, borderColor: color.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -space.sm / 2, rowGap: space.md },
  cell: { width: "50%", paddingHorizontal: space.sm / 2 },
  tile: { borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line, overflow: "hidden" },
  tileOn: { borderColor: color.ink, ...shadow.card },
  tilePhoto: { width: "100%", height: 108, backgroundColor: color.line },
  tileCheck: { position: "absolute", top: space.sm, right: space.sm },
  usual: { position: "absolute", top: space.sm, left: space.sm, backgroundColor: color.coral, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  other: { gap: space.sm },
  otherRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  input: { flex: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.paper, paddingHorizontal: space.lg, fontFamily: font.body, fontSize: 16, color: color.ink },
  note: { flex: 0, minHeight: 110, paddingTop: space.md, paddingBottom: space.md, textAlignVertical: "top", lineHeight: 22 },
  find: { width: 52, height: 52, borderRadius: 26, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" },
  place: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, paddingRight: space.lg, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line },
  placePhoto: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: color.line },
  facts: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: color.faint },
  skeleton: { height: 100, borderRadius: radius.lg, backgroundColor: color.line, opacity: 0.6 },
  skip: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: space.lg },
  summary: { backgroundColor: color.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, paddingHorizontal: space.lg },
  line: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 66, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: space.xl, paddingBottom: space.xxl, backgroundColor: color.canvas },
});
