import { DateTime } from "luxon";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { Itinerary } from "@shared/schema";
import { money, placeName } from "@/lib/copy";
import { Button, Icon, Press, T, type IconName } from "@/ui/kit";
import { color, radius, space } from "@/ui/theme";

/**
 * "Is this the plan?" Before it's chosen: one clear button that makes it yours (saved,
 * reminded, ready for the calendar). After: what you need now, when it starts, and how to
 * get to the first stop.
 */
export function PlanCommit({ plan, saved, onSet, onDirections, onCalendar }: { plan: Itinerary; saved: boolean; onSet: () => void; onDirections: () => void; onCalendar: () => void }) {
  const zone = plan.request.location.timezone;
  const start = DateTime.fromISO(plan.stops[0]?.arrival ?? "").setZone(zone);
  const now = DateTime.now().setZone(zone);
  if (!start.isValid) return null;
  const when = start.toFormat("cccc d LLLL, h:mm a");
  const mins = start.diff(now, "minutes").minutes;
  const soon =
    mins < -5
      ? "Happening now"
      : mins < 60
        ? `Starts in ${Math.max(1, Math.round(mins))} min`
        : mins < 24 * 60 && start.hasSame(now, "day")
          ? `Today, starts in ${Math.round(mins / 60)} hr`
          : start.hasSame(now.plus({ days: 1 }), "day")
            ? "Tomorrow"
            : `In ${Math.round(start.startOf("day").diff(now.startOf("day"), "days").days)} days`;
  if (!saved)
    return (
      <Animated.View entering={FadeIn.duration(240)} style={s.offer} testID="plan-commit">
        <T v="eyebrow" tone={color.coralText}>
          Ready when you are
        </T>
        <T v="title" style={{ fontSize: 22, lineHeight: 27 }}>
          Make this your plan for {when}
        </T>
        <T v="small" tone={color.inkSoft}>
          It goes into Saved, you get a reminder before it starts, and you can add it to your calendar.
        </T>
        <Button kind="dark" size="lg" icon="check" label="Set as my plan" onPress={onSet} testID="set-plan" />
      </Animated.View>
    );
  return (
    <Animated.View entering={FadeIn.duration(240)} style={s.mine} testID="plan-mine">
      <View style={s.mineTop}>
        <View style={s.tick}>
          <Icon name="check" size={16} tint={color.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="smallStrong" tone={color.paper}>
            Your plan · {soon}
          </T>
          <T v="small" tone="#C7CCE4">
            {when} · first stop {placeName(plan.stops[0].place.name)}
          </T>
        </View>
      </View>
      <View style={s.mineActions}>
        <Button kind="primary" icon="navigation" label="Directions" onPress={onDirections} style={{ flex: 1 }} testID="plan-directions" />
        <Button kind="soft" icon="calendar" label="Calendar" onPress={onCalendar} style={{ flex: 1 }} testID="plan-calendar" />
      </View>
    </Animated.View>
  );
}

type Item = { key: string; icon: IconName; text: string; action?: { label: string; run: () => void } };

/** A short, plan-specific checklist: tables to book, hours to confirm, money and ID. */
export function BeforeYouGo({ plan, onBook }: { plan: Itinerary; onBook: (index: number) => void }) {
  const [done, setDone] = useState<string[]>([]);
  const items: Item[] = [];
  plan.stops.forEach((stop, i) => {
    const types = `${stop.place.category} ${stop.place.types.join(" ")}`;
    const name = placeName(stop.place.name);
    if (/restaurant|steak|bistro|brunch/.test(types) && !/fast_food|food_court|cafe|bakery/.test(types))
      items.push({ key: `book-${i}`, icon: "book-open", text: `Book a table at ${name}`, action: { label: "Book", run: () => onBook(i) } });
    else if (/escape|movie|cinema|theat|performing_arts|comedy|museum|aquarium|tour/.test(types))
      items.push({ key: `tix-${i}`, icon: "tag", text: `Get tickets or a time slot for ${name}`, action: { label: "Book", run: () => onBook(i) } });
    if (stop.hoursConfidence !== "applicable") items.push({ key: `hours-${i}`, icon: "clock", text: `Check ${name} is open then` });
    if (/\bbar\b|_bar\b|pub|lounge|brewery|night_club|wine/.test(types) && !plan.request.alcoholFree) items.push({ key: `id-${i}`, icon: "credit-card", text: `Bring ID for ${name}` });
  });
  const c = plan.cost;
  items.push({
    key: "money",
    icon: "dollar-sign",
    text: c.high ? `Budget about ${money(c.low, c.currency)}–${money(c.high, c.currency)} each${c.unknown ? `, plus ${c.unknown} place${c.unknown > 1 ? "s" : ""} without a listed price` : ""}` : c.unknown ? "Prices aren’t listed; bring a card" : "Nothing to pay",
  });
  if (plan.request.mode === "TRANSIT") items.push({ key: "transit", icon: "navigation", text: `About ${(plan.totalMeters / 1000).toFixed(1)} km by transit; have a Presto card or tap to pay` });
  const left = items.filter((x) => !done.includes(x.key)).length;
  return (
    <View style={s.check} testID="before-you-go">
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <T v="heading" style={{ flex: 1 }}>
          Before you go
        </T>
        <T v="small" tone={color.muted}>
          {left ? `${left} to do` : "All set"}
        </T>
      </View>
      {items.map((x) => {
        const on = done.includes(x.key);
        return (
          <View key={x.key} style={s.item}>
            <Press accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={x.text} onPress={() => setDone(on ? done.filter((k) => k !== x.key) : [...done, x.key])} style={[s.box, on && s.boxOn]} testID={`todo-${x.key}`}>
              {on ? <Icon name="check" size={14} tint={color.paper} /> : null}
            </Press>
            <Icon name={x.icon} size={15} tint={color.muted} />
            <T v="small" tone={on ? color.muted : color.ink} style={[{ flex: 1 }, on && { textDecorationLine: "line-through" }]}>
              {x.text}
            </T>
            {x.action && !on ? (
              <Press accessibilityRole="button" accessibilityLabel={`${x.action.label}: ${x.text}`} onPress={x.action.run} style={s.itemAction}>
                <T v="smallStrong" tone={color.coralText}>
                  {x.action.label}
                </T>
              </Press>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  offer: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.coralTint, borderWidth: 1, borderColor: color.coral },
  mine: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.ink },
  mineTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  tick: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.coral, alignItems: "center", justifyContent: "center" },
  mineActions: { flexDirection: "row", gap: space.sm },
  check: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  item: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: color.lineStrong, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: color.ink, borderColor: color.ink },
  itemAction: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
});
