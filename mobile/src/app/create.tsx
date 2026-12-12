import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { router } from "@/lib/nav";
import { DateTime } from "luxon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { areaByKey, areas, defaultRadius, nearestArea, type Area } from "@shared/areas";
import { buildRequest, describe, interpret } from "@shared/intent";
import { companions as companionKeys, vibes as vibeKeys, type PlanRequest, type Vibe } from "@shared/schema";
import { setGuideSeed } from "@/lib/guideSeed";
import { useStore } from "@/lib/store";
import { FREE, plansLeft } from "@shared/plus";
import { Avatar, planWith } from "@/home/People";
import { planAround } from "@/home/actions";
import { companionCopy, examplePrompts, modeCopy, vibeCopy } from "@/lib/copy";
import { Button, Card, Chip, Icon, IconButton, Notice, Press, Sheet, T, type IconName } from "@/ui/kit";
import { color, font, radius, shadow, space } from "@/ui/theme";

type Field = "who" | "when" | "budget" | "travel" | "length" | "vibe" | "area";
type Overrides = {
  companions?: PlanRequest["companions"];
  participants?: number;
  date?: string;
  startTime?: string;
  budget?: { amount: number; basis: "person" | "total" };
  mode?: PlanRequest["mode"];
  duration?: number;
  vibes?: Vibe[];
  areaKey?: string;
  /** Device location (rounded to ~100 m), only when the user taps "Near me". */
  near?: { lat: number; lng: number; areaKey: string };
  indoorOnly?: boolean;
  alcoholFree?: boolean;
};
const ZONE = "America/Toronto";

/** The Create sheet: every way to start a plan in one place (opened from the centre tab). */
export default function Create() {
  const store = useStore();
  const { profile, status, demo } = store;
  // Arriving from onboarding, the composer starts with a suggestion built from the new taste profile.
  const { starter, surprise } = useLocalSearchParams<{ starter?: string; surprise?: string }>();
  const [text, setText] = useState(typeof starter === "string" ? starter : "");
  const [o, setO] = useState<Overrides>({});
  const [field, setField] = useState<Field | null>(null);
  const now = DateTime.now().setZone(ZONE);

  // Interpret on every keystroke: deterministic, on-device, free.
  const minuteKey = now.toFormat("yyyy-MM-dd HH:mm");
  const request = useMemo(() => {
    const draft = interpret(text, now);
    const nearArea: Area | undefined = o.near
      ? { ...areaByKey(o.near.areaKey)!, key: "near-me", name: "Near you", center: { lat: o.near.lat, lng: o.near.lng } }
      : undefined;
    const base = buildRequest(text, draft, profile, now, { area: nearArea ?? areaByKey(o.areaKey) });
    const r: PlanRequest = { ...base };
    if (o.companions) r.companions = o.companions;
    if (o.participants) r.participants = o.participants;
    if (o.date) r.date = o.date;
    if (o.startTime) r.startTime = o.startTime;
    if (o.mode) {
      r.mode = o.mode;
      if (!draft.radius) r.area = { ...r.area, radius: defaultRadius(o.mode) };
    }
    if (o.duration) r.duration = o.duration;
    if (o.vibes) r.vibes = o.vibes;
    if (o.indoorOnly !== undefined) r.indoorOnly = o.indoorOnly;
    if (o.alcoholFree !== undefined) r.alcoholFree = o.alcoholFree;
    const budget = o.budget ?? (r.budgetBasis === "total" ? { amount: r.budget * base.participants, basis: "total" as const } : undefined);
    if (budget) {
      r.budgetBasis = budget.basis;
      r.budget = budget.basis === "total" ? Math.round((budget.amount / r.participants) * 100) / 100 : budget.amount;
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, o, profile, minuteKey]);
  const chips = describe(request, now);
  const totalBudget = Math.round(request.budgetBasis === "total" ? request.budget * request.participants : request.budget);

  const ready = Boolean(status && (status.places || status.demo));
  const left = store.limits ? plansLeft(profile) : Infinity;
  // "Surprise me" is the one path that plans without asking anything.
  const plan = (prompt = text) => {
    if (left <= 0) return router.push({ pathname: "/plus", params: { reason: "limit" } });
    store.setPending({ ...request, prompt: prompt.slice(0, 1500) });
    store.track("plan_requested", { words: prompt.trim().split(/\s+/).filter(Boolean).length, edited: Object.keys(o).length });
    router.replace("/plan/new");
  };
  // Web: Escape closes Create, unless a sheet on it already handled the key. Only while
  // Create is the screen in front: it stays mounted under the guide and plan screens.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "web") return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        if (router.canGoBack()) router.back();
        else router.replace("/");
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, []),
  );
  // Home's first-run "Surprise me" lands here and plans straight away, once the server is known.
  const surprised = useRef(false);
  useEffect(() => {
    if (surprise !== "1" || surprised.current || !ready) return;
    surprised.current = true;
    if (store.unlocked) plan("Surprise me with something memorable");
    else router.push({ pathname: "/plus", params: { reason: "surprise" } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surprise, ready]);
  // Typed ideas go through the guided questions first, minus whatever the words already answer,
  // so the plan is built from choices and not from guesses.
  const clarify = () => {
    setGuideSeed({ request: { ...request, prompt: text.slice(0, 1500) }, text: text.slice(0, 400) });
    router.push("/guide");
  };
  const chipRow: { key: Field; icon: IconName; label: string }[] = [
    { key: "who", icon: companionCopy[request.companions ?? "partner"].icon, label: chips.who },
    { key: "when", icon: "calendar", label: chips.when },
    { key: "budget", icon: "credit-card", label: chips.budget },
    { key: "travel", icon: modeCopy[request.mode].icon, label: chips.travel },
    { key: "length", icon: "clock", label: chips.length },
    { key: "area", icon: "map-pin", label: chips.area },
    { key: "vibe", icon: "star", label: chips.vibe || "Any vibe" },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.canvas }} edges={["top"]}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.header}>
          <T v="title" accessibilityRole="header" aria-level={1}>
            New plan
          </T>
          <IconButton icon="x" label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        </View>


        {profile.people.length ? (
          <View style={{ gap: space.sm }}>
            <T v="heading">Plan with</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.lg }}>
              {profile.people.map((p) => (
                <Press key={p.id} testID={`create-with-${p.id}`} accessibilityRole="button" accessibilityLabel={`Plan with ${p.name}`} onPress={() => planWith(p)} style={{ alignItems: "center", gap: 6, width: 64 }}>
                  <Avatar name={p.name} size={52} />
                  <T v="small" numberOfLines={1}>
                    {p.name}
                  </T>
                </Press>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <Animated.View entering={FadeInDown.duration(240)} style={s.composer}>
          <T v="heading">Describe it</T>
          <TextInput
            testID="prompt-input"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={1500}
            accessibilityLabel="Describe the experience you want"
            placeholder="Saturday with my partner, $100 total, romantic but a little adventurous…"
            placeholderTextColor={color.faint}
            style={s.input}
          />
          <View style={s.heardHeader}>
            <T v="eyebrow" tone={color.muted}>
              {text.trim() ? "Here’s what I heard" : "Your defaults"}
            </T>
            {Object.keys(o).length ? (
              <Pressable onPress={() => setO({})} accessibilityRole="button" hitSlop={8}>
                <T v="smallStrong" tone={color.coralText}>
                  Reset
                </T>
              </Pressable>
            ) : null}
          </View>
          {/* One swipeable row keeps "Plan it" in view on small phones. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
            {chipRow.map((c) => (
              <Chip key={c.key} testID={`chip-${c.key}`} icon={c.icon} label={c.label} onPress={() => setField(c.key)} tone={c.key === "budget" ? "yellow" : c.key === "vibe" ? "lavender" : "mint"} />
            ))}
            {chips.needs ? (
              <Chip testID="chip-needs" icon="check-circle" label={chips.needs} onPress={() => router.push({ pathname: "/profile", params: { edit: "1" } })} tone="lavender" />
            ) : null}
            <Chip
              testID="chip-alcohol"
              icon="slash"
              label={request.alcoholFree ? "Alcohol-free" : "Drinks OK"}
              selected={request.alcoholFree}
              onPress={() => setO({ ...o, alcoholFree: !request.alcoholFree })}
            />
            <Chip
              icon="umbrella"
              label={request.indoorOnly ? "Indoors only" : "Indoor or outdoor"}
              selected={request.indoorOnly}
              onPress={() => setO({ ...o, indoorOnly: !request.indoorOnly })}
            />
          </ScrollView>
          <View style={s.actions}>
            <Button testID="plan-it" kind="dark" size="lg" label="Plan it" icon="arrow-right" onPress={clarify} disabled={!ready} style={{ flex: 1 }} />
            <Button
              kind="soft"
              size="lg"
              icon="shuffle"
              label="Surprise"
              testID="surprise-me"
              style={{ flex: 1 }}
              onPress={() => (store.unlocked ? plan("Surprise me with something memorable") : router.push({ pathname: "/plus", params: { reason: "surprise" } }))}
            />
          </View>
          {store.unlocked ? null : (
            <Pressable accessibilityRole="button" onPress={() => router.push("/plus")} hitSlop={6} testID="allowance">
              <T v="small" tone={left <= 1 ? color.coralText : color.muted} style={{ textAlign: "center" }}>
                {left > 0 ? `${left} of ${FREE.plansPerMonth} free plans left this month.` : "No free plans left this month."} Get unlimited with Plus
              </T>
            </Pressable>
          )}
        </Animated.View>

        {status && !ready ? (
          <Notice tone="coral" icon="alert-circle">
            Planning isn’t switched on for this server yet. Add the Google Places and AI keys (see README), or run it in demo mode.
          </Notice>
        ) : !status ? (
          <Notice tone="coral" icon="wifi-off">
            Can’t reach the Whimway server. Check your connection and that the API is running, then pull to retry.
          </Notice>
        ) : demo ? (
          <Notice icon="info">Demo mode. The places are real; hours, prices and travel times are estimates.</Notice>
        ) : null}

        <Press testID="guide-start" accessibilityRole="button" accessibilityLabel="Build it step by step" onPress={() => (setGuideSeed(null), router.push("/guide"))} style={s.nearby}>
          <View style={[s.nearbyIcon, { backgroundColor: color.coralTint }]}>
            <Icon name="list" size={18} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Build it step by step</T>
            <T v="small" tone={color.muted}>
              Food, something to do, how you’re getting there. You pick the places.
            </T>
          </View>
          <Icon name="chevron-right" tint={color.faint} />
        </Press>

        {profile.favourites.length ? (
          <View style={{ gap: space.sm }}>
            <T v="heading">Plan around a saved place</T>
            {profile.favourites.slice(0, 3).map((f) => (
              <Press key={f.id} accessibilityRole="button" accessibilityLabel={`Plan around ${f.name}`} onPress={() => planAround(f, profile, store)} style={s.nearby}>
                <View style={s.nearbyIcon}>
                  <Icon name="heart" size={18} />
                </View>
                <T v="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                  {f.name}
                </T>
                <Icon name="chevron-right" tint={color.faint} />
              </Press>
            ))}
          </View>
        ) : null}

        <Press testID="create-import" accessibilityRole="button" onPress={() => router.push("/import")} style={s.nearby}>
          <View style={s.nearbyIcon}>
            <Icon name="link" size={18} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Open a shared plan</T>
            <T v="small" tone={color.muted}>
              Paste a link someone sent you.
            </T>
          </View>
          <Icon name="chevron-right" tint={color.faint} />
        </Press>

        <T v="heading" style={s.section}>
          Need a spark?
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingRight: space.xl }} style={{ marginHorizontal: -space.xl, paddingLeft: space.xl }}>
          {examplePrompts.map((e, i) => (
            <Pressable
              key={e.title}
              accessibilityRole="button"
              accessibilityLabel={`Use idea: ${e.prompt}`}
              onPress={() => setText(e.prompt)}
              style={({ pressed }) => [s.idea, { backgroundColor: [color.mintTint, color.lavenderTint, color.yellowTint, color.coralTint][i % 4] }, pressed && { opacity: 0.8 }]}
            >
              <Icon name={e.icon} size={20} />
              <T v="bodyStrong" style={{ marginTop: space.md }}>
                {e.title}
              </T>
              <T v="small" tone={color.inkSoft} numberOfLines={3}>
                “{e.prompt}”
              </T>
            </Pressable>
          ))}
        </ScrollView>


      </ScrollView>

      <Editors field={field} close={() => setField(null)} request={request} o={o} setO={setO} totalBudget={totalBudget} now={now} />
    </SafeAreaView>
  );
}

function Editors({ field, close, request, o, setO, totalBudget, now }: { field: Field | null; close: () => void; request: PlanRequest; o: Overrides; setO: (o: Overrides) => void; totalBudget: number; now: DateTime }) {
  const days = Array.from({ length: 7 }, (_, i) => now.plus({ days: i }));
  const times = ["10:00", "12:00", "14:00", "16:00", "17:30", "18:30", "19:30", "20:30", "21:30"];
  const titles: Record<Field, string> = { who: "Who’s coming?", when: "When?", budget: "Budget", travel: "Getting around", length: "How long?", vibe: "The vibe", area: "Where?" };
  const isPast = (date: string, time: string) => DateTime.fromISO(`${date}T${time}`, { zone: ZONE }) <= now.plus({ minutes: 20 });
  const amount = o.budget?.amount ?? totalBudget;
  const basis = o.budget?.basis ?? request.budgetBasis;
  return (
    <Sheet open={field !== null} onClose={close} title={field ? titles[field] : ""} footer={<Button label="Done" kind="dark" onPress={close} />}>
      {field === "who" ? (
        <View style={{ gap: space.lg }}>
          <View style={s.chips}>
            {companionKeys.map((c) => (
              <Chip key={c} icon={companionCopy[c].icon} label={companionCopy[c].label} selected={request.companions === c} onPress={() => setO({ ...o, companions: c, participants: c === "partner" ? 2 : c === "solo" ? 1 : Math.max(3, request.participants) })} />
            ))}
          </View>
          <Stepper label="People" value={request.participants} min={1} max={20} onChange={(participants) => setO({ ...o, participants })} />
        </View>
      ) : null}
      {field === "when" ? (
        <View style={{ gap: space.lg }}>
          <View style={s.chips}>
            {days.map((d, i) => (
              <Chip key={d.toISODate()} label={i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toFormat("ccc d")} selected={request.date === d.toISODate()} onPress={() => setO({ ...o, date: d.toISODate()! })} />
            ))}
          </View>
          <View style={s.chips}>
            {times.map((t) => (
              <Chip key={t} label={DateTime.fromISO(`2000-01-01T${t}`).toFormat("h:mm a")} selected={request.startTime === t} onPress={() => !isPast(request.date, t) && setO({ ...o, startTime: t })} tone={isPast(request.date, t) ? "neutral" : "mint"} />
            ))}
          </View>
          <T v="small" tone={color.muted}>
            Times are Toronto time. Past times are skipped.
          </T>
        </View>
      ) : null}
      {field === "budget" ? (
        <View style={{ gap: space.lg }}>
          <View style={s.chips}>
            <Chip label="Total for everyone" selected={basis === "total"} onPress={() => setO({ ...o, budget: { amount: basis === "total" ? amount : Math.round(amount * request.participants), basis: "total" } })} />
            <Chip label="Per person" selected={basis === "person"} onPress={() => setO({ ...o, budget: { amount: basis === "person" ? amount : Math.round(amount / request.participants), basis: "person" } })} />
          </View>
          <Stepper label={basis === "total" ? "Total budget" : "Per person"} prefix="$" value={Math.round(amount)} min={0} max={2000} step={10} onChange={(v) => setO({ ...o, budget: { amount: v, basis } })} />
          <T v="small" tone={color.muted}>
            {basis === "total" ? `≈ $${Math.round(amount / request.participants)} per person. ` : ""}Estimates only — excludes taxes, tips and transport.
          </T>
        </View>
      ) : null}
      {field === "travel" ? (
        <View style={s.chips}>
          {(["WALK", "TRANSIT", "DRIVE"] as const).map((m) => (
            <Chip key={m} icon={modeCopy[m].icon} label={modeCopy[m].label} selected={request.mode === m} onPress={() => setO({ ...o, mode: m })} />
          ))}
        </View>
      ) : null}
      {field === "length" ? (
        <View style={s.chips}>
          {[120, 180, 240, 300, 360, 480].map((d) => (
            <Chip key={d} label={`${d / 60} hours`} selected={request.duration === d} onPress={() => setO({ ...o, duration: d })} />
          ))}
        </View>
      ) : null}
      {field === "vibe" ? (
        <View style={s.chips}>
          {vibeKeys.map((v) => (
            <Chip
              key={v}
              icon={vibeCopy[v].icon}
              label={vibeCopy[v].label}
              selected={request.vibes.includes(v)}
              onPress={() => setO({ ...o, vibes: request.vibes.includes(v) ? request.vibes.filter((x) => x !== v) : [...request.vibes, v].slice(-4) })}
            />
          ))}
        </View>
      ) : null}
      {field === "area" ? (
        <View style={{ gap: space.sm }}>
          <NearMe
            active={Boolean(o.near)}
            onLocated={(near) => setO({ ...o, near, areaKey: undefined })}
          />
          {areas.map((a) => (
            <Pressable key={a.key} accessibilityRole="radio" accessibilityState={{ checked: request.location.name === a.name }} aria-checked={request.location.name === a.name} onPress={() => setO({ ...o, areaKey: a.key, near: undefined })} style={[s.areaRow, request.location.name === a.name && { borderColor: color.ink, backgroundColor: color.paper }]}>
              <Icon name="map-pin" size={16} tint={request.location.name === a.name ? color.coralText : color.muted} />
              <T v="bodyStrong" style={{ flex: 1 }}>
                {a.name}
              </T>
              <T v="small" tone={color.muted}>
                {a.city}
              </T>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

function NearMe({ active, onLocated }: { active: boolean; onLocated: (near: { lat: number; lng: number; areaKey: string }) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "denied" | "outside" | "error">("idle");
  const locate = async () => {
    setState("busy");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setState("denied");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      // Round to ~100 m: precise enough to plan nearby, never an exact address.
      const point = { lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000 };
      const area = nearestArea(point);
      if (!area) return setState("outside");
      onLocated({ ...point, areaKey: area.key });
      setState("idle");
    } catch {
      setState("error");
    }
  };
  return (
    <View style={{ gap: space.sm, marginBottom: space.sm }}>
      <Pressable accessibilityRole="button" onPress={locate} style={[s.areaRow, active && { borderColor: color.ink, backgroundColor: color.paper }]} testID="near-me">
        <Icon name="crosshair" size={16} tint={active ? color.coralText : color.muted} />
        <T v="bodyStrong" style={{ flex: 1 }}>
          {state === "busy" ? "Finding you…" : "Near me"}
        </T>
        <T v="small" tone={color.muted}>
          {active ? "Using your location" : "Uses location once"}
        </T>
      </Pressable>
      {state === "denied" ? <Notice icon="map-pin">Location is off for Whimway. Pick an area below, or allow location in Settings.</Notice> : null}
      {state === "outside" ? <Notice icon="map">Whimway plans outings in the Greater Toronto Area for now. Pick an area below to start.</Notice> : null}
      {state === "error" ? <Notice tone="coral" icon="alert-circle">Couldn’t get your location. Pick an area below instead.</Notice> : null}
    </View>
  );
}

function Stepper({ label, value, onChange, min, max, step = 1, prefix = "" }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; prefix?: string }) {
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <T v="bodyStrong" style={{ flex: 1 }}>
        {label}
      </T>
      <IconButton icon="minus" label={`Decrease ${label}`} onPress={() => onChange(Math.max(min, value - step))} />
      <T v="heading" style={{ minWidth: 64, textAlign: "center" }} accessibilityLiveRegion="polite">
        {prefix}
        {value}
      </T>
      <IconButton icon="plus" label={`Increase ${label}`} onPress={() => onChange(Math.min(max, value + step))} />
    </Card>
  );
}

const s = StyleSheet.create({
  nearby: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  nearbyIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.mintTint, alignItems: "center", justifyContent: "center" },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: space.xl },
  guide: { flexDirection: "row", alignItems: "center", gap: space.lg, backgroundColor: color.coral, borderRadius: radius.xl, padding: space.xl, ...shadow.lift },
  guideGo: { width: 52, height: 52, borderRadius: 26, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" },
  page: { padding: space.xl, paddingBottom: space.xxxl, gap: space.lg, maxWidth: 680, width: "100%", alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.sm },
  demoPill: { backgroundColor: color.yellowTint, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  composer: { backgroundColor: color.paper, borderRadius: radius.xl, borderWidth: 1, borderColor: color.line, padding: space.lg, gap: space.md, ...shadow.lift },
  input: { minHeight: 84, fontFamily: font.body, fontSize: 18, lineHeight: 26, color: color.ink, textAlignVertical: "top", padding: 0 },
  heardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  actions: { flexDirection: "row", gap: space.md, alignItems: "center", marginTop: space.xs },
  section: { marginTop: space.lg },
  idea: { width: 210, minHeight: 150, borderRadius: radius.lg, padding: space.lg, gap: 4 },
  recent: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, minHeight: 64 },
  recentIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.mintTint, alignItems: "center", justifyContent: "center" },
  areaRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: color.line },
});
