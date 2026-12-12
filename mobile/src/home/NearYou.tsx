import { DateTime } from "luxon";
import { useEffect, useMemo, useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { areaByKey, defaultArea, nearestArea } from "@shared/areas";
import { buildRequest, interpret } from "@shared/intent";
import type { CandidatePlace } from "@shared/schema";
import { api } from "@/lib/api";
import { placeName } from "@/lib/copy";
import { useStore } from "@/lib/store";
import { planAround } from "@/home/actions";
import { Gallery, Stars, WeekHours } from "@/plan/PlaceBits";
import { PlaceImage } from "@/plan/PlaceImage";
import { Button, Chip, Press, Sheet, T } from "@/ui/kit";
import { color, radius, space } from "@/ui/theme";

type Place = CandidatePlace & { meters: number };
const ZONE = "America/Toronto";
const tabs = [
  { key: "eat", label: "Eat", group: "custom", text: "restaurants" },
  { key: "do", label: "Do", group: "attractions" },
  { key: "play", label: "Play", group: "games" },
  { key: "drinks", label: "Drinks", group: "drinks" },
] as const;
const km = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`);

/** Real places open around your area right now, with photos, ratings and hours. */
export function NearYou() {
  const store = useStore();
  const { profile } = store;
  const hour = DateTime.now().setZone(ZONE).hour;
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>(hour >= 21 ? "drinks" : hour >= 11 && hour < 14 ? "eat" : hour >= 17 ? "eat" : "do");
  const [places, setPlaces] = useState<{ key: string; list: Place[] } | null>(null);
  const [open, setOpen] = useState<Place | null>(null);
  const area = areaByKey(profile.homeArea) ?? defaultArea;
  const request = useMemo(() => {
    const now = DateTime.now().setZone(ZONE);
    const base = buildRequest("", interpret("", now), profile, now, { area });
    const at = now.plus({ minutes: 30 - (now.minute % 30) });
    return { ...base, date: at.toISODate()!, startTime: at.toFormat("HH:mm"), duration: 180, anchorPlaceIds: [] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area.key]);
  const current = tabs.find((t) => t.key === tab)!;
  const key = `${tab}|${area.key}`;
  useEffect(() => {
    let live = true;
    void api<{ places: Place[] }>("guide/options", { request, group: current.group, text: "text" in current ? current.text : undefined, openFor: 60, limit: 10, demo: store.demo })
      .then((r) => live && setPlaces({ key, list: r.places.filter((p) => p.photos.length).concat(r.places.filter((p) => !p.photos.length)).slice(0, 10) }))
      .catch(() => live && setPlaces({ key, list: [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const list = places?.key === key ? places.list : null;
  const today = DateTime.now().setZone(ZONE).toFormat("cccc");
  const until = (p: Place) => p.hours.find((h) => h.startsWith(today))?.split(/[–-]\s*/).pop()?.trim();

  return (
    <View style={{ gap: space.md }} testID="near-you">
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <T v="heading" style={{ flex: 1 }}>
          Open near you now
        </T>
        <T v="small" tone={color.muted}>
          {area.name}
        </T>
      </View>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        {tabs.map((t) => (
          <Chip key={t.key} label={t.label} selected={tab === t.key} onPress={() => setTab(t.key)} testID={`near-${t.key}`} />
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingRight: space.xl }} style={{ marginHorizontal: -space.xl, paddingLeft: space.xl }}>
        {list === null
          ? [0, 1, 2].map((i) => <View key={i} style={[s.card, s.skeleton]} />)
          : list.length
            ? list.map((p) => (
                <Press key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}, ${km(p.meters)} away${p.rating ? `, rated ${p.rating.toFixed(1)}` : ""}`} onPress={() => setOpen(p)} style={s.card} scaleTo={0.98} testID={`near-place-${p.id}`}>
                  <PlaceImage place={p} style={s.photo} />
                  <View style={s.body}>
                    <T v="bodyStrong" numberOfLines={1}>
                      {placeName(p.name)}
                    </T>
                    <T v="small" tone={color.muted} numberOfLines={1}>
                      {km(p.meters)}
                      {p.rating ? ` · ★ ${p.rating.toFixed(1)}` : ""}
                      {until(p) ? ` · until ${until(p)}` : ""}
                    </T>
                  </View>
                </Press>
              ))
            : [
                <View key="none" style={[s.card, { justifyContent: "center", padding: space.lg }]}>
                  <T v="small" tone={color.muted}>
                    Nothing open nearby for this right now. Try another tab.
                  </T>
                </View>,
              ]}
      </ScrollView>
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open ? placeName(open.name) : ""}>
        {open ? (
          <View style={{ gap: space.lg }}>
            <PlaceImage place={open} style={s.hero} />
            <View style={{ gap: space.xs }}>
              <T v="small" tone={color.muted}>
                {open.category[0].toUpperCase() + open.category.slice(1)} · {km(open.meters)} away
              </T>
              <Stars rating={open.rating} reviews={open.reviews} />
              {open.address ? (
                <T v="small" tone={color.muted}>
                  {open.address}
                </T>
              ) : null}
            </View>
            <WeekHours hours={open.hours} iso={DateTime.now().setZone(ZONE).toISO()!} zone={ZONE} />
            <Gallery place={open} inline />
            <Button label="Plan an outing around it" icon="arrow-right" testID="near-plan-around" onPress={() => (setOpen(null), planAround({ id: open.id, name: open.name, category: open.category, area: nearestArea(open.point)?.key }, profile, store))} />
            <Button kind="soft" label="Open in Maps" icon="map" onPress={() => void Linking.openURL(open.mapsUrl)} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: 200, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  skeleton: { height: 186, backgroundColor: color.line, borderWidth: 0 },
  photo: { width: "100%", height: 120, backgroundColor: color.line },
  body: { padding: space.md, gap: 2 },
  hero: { width: "100%", aspectRatio: 16 / 9, maxHeight: 260, borderRadius: radius.lg, backgroundColor: color.line },
});
