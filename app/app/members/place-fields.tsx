"use client";

import { useState } from "react";
import { LEVEL_LABEL, PLACE, type PlaceLevel, type Scope, type ScopeColumn } from "@/app/app/admin/new-account/tiers";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { sortWards } from "@/lib/geo/ward-order";
import { placesIn, type Place } from "./places";

export type ChosenPlaces = Partial<Record<PlaceLevel, string>>;

const LEVELS = Object.keys(PLACE) as PlaceLevel[];
const inWords = (level: PlaceLevel) => (level === "lga" ? "an LGA" : `a ${LEVEL_LABEL[level].toLowerCase()}`);

/**
 * The places a role needs, picked from the top down: an LGA, then a ward in it,
 * then a polling unit in that. Used wherever someone is given a role. `scope` is
 * the part of the area that is already settled. What is listed here is a help;
 * the database decides who may be put where.
 */
export function usePlaces(scope: Scope) {
  const [chosen, setChosen] = useState<ChosenPlaces>({});
  // Kept by the place they are inside, so a slow answer never lands in the wrong list.
  const [lists, setLists] = useState<Record<string, Place[] | "loading" | "failed">>({});

  function insideOf(level: PlaceLevel, picked = chosen): string | null {
    const { above } = PLACE[level];
    if (!above) return null;
    const upper = LEVELS.find((l) => PLACE[l].column === above)!;
    return scope[above] ?? picked[upper] ?? null;
  }
  const keyOf = (level: PlaceLevel, picked = chosen) => {
    if (!PLACE[level].above) return level;
    const inside = insideOf(level, picked);
    return inside ? `${level}:${inside}` : null;
  };
  async function load(level: PlaceLevel, key: string) {
    setLists((all) => ({ ...all, [key]: "loading" }));
    const found = await placesIn(level, key.split(":")[1] ?? null).catch(() => null);
    setLists((all) => ({ ...all, [key]: found ?? "failed" }));
  }
  function loadFor(levels: PlaceLevel[], picked = chosen) {
    for (const level of levels) {
      const key = keyOf(level, picked);
      if (key && (!lists[key] || lists[key] === "failed")) void load(level, key);
    }
  }

  return {
    chosen,
    insideOf,
    loadFor,
    reload: (level: PlaceLevel) => {
      const key = keyOf(level);
      if (key) void load(level, key);
    },
    listOf: (level: PlaceLevel) => {
      const key = keyOf(level);
      return key ? (lists[key] ?? "loading") : null;
    },
    /** Choosing a place empties every one below it, also those the role does not
     *  ask for now: switching the role back would show a unit from the old area. */
    pick: (level: PlaceLevel, id: string, needed: PlaceLevel[]) => {
      const picked = { ...chosen, [level]: id || undefined };
      for (const l of LEVELS.slice(LEVELS.indexOf(level) + 1)) delete picked[l];
      setChosen(picked);
      loadFor(needed.slice(needed.indexOf(level) + 1), picked);
    },
    /** Puts a place that was just added in its list. */
    include: (level: PlaceLevel, place: Place) => {
      const key = keyOf(level);
      if (!key) return;
      setLists((all) => {
        const list = all[key];
        const now = [...(Array.isArray(list) ? list : []), place];
        return { ...all, [key]: level === "ward" ? sortWards(now) : now.sort((a, b) => a.name.localeCompare(b.name)) };
      });
    },
  };
}

export function PlaceFields({
  places,
  needed,
  errors,
  hints,
  onPick,
  canAdd,
  onAdd,
}: {
  places: ReturnType<typeof usePlaces>;
  needed: PlaceLevel[];
  errors?: Partial<Record<ScopeColumn, string>>;
  hints?: Partial<Record<PlaceLevel, string>>;
  onPick: (level: PlaceLevel, id: string) => void;
  /** Levels where the person may add a place the list is missing. */
  canAdd?: (level: PlaceLevel) => boolean;
  onAdd?: (level: PlaceLevel) => void;
}) {
  return needed.map((level, i) => {
    const list = places.listOf(level);
    const ready = Array.isArray(list);
    const { column } = PLACE[level];
    const addable = ready && !!canAdd?.(level);
    return (
      <div key={level} className="flex flex-col items-start gap-2 *:first:w-full">
        <Select
          label={LEVEL_LABEL[level]}
          name={column}
          value={places.chosen[level] ?? ""}
          disabled={!ready}
          onChange={(e) => onPick(level, e.target.value)}
          hint={ready && list.length === 0 && addable ? "Nothing is listed here yet." : hints?.[level]}
          error={
            errors?.[column] ??
            (list === "failed"
              ? "This list could not be loaded."
              : ready && list.length === 0 && !addable
                ? "Nothing is listed here yet. Add it under Places first."
                : undefined)
          }
        >
          <option value="">
            {!list
              ? `Choose ${inWords(needed[i - 1])} first`
              : list === "loading"
                ? "Loading…"
                : `Choose ${inWords(level)}`}
          </option>
          {ready
            ? list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            : null}
        </Select>
        {list === "failed" ? (
          <Button variant="secondary" size="sm" onClick={() => places.reload(level)}>
            Try again
          </Button>
        ) : null}
        {addable ? (
          <Button variant="secondary" size="sm" onClick={() => onAdd?.(level)}>
            Not listed? Add {inWords(level)}
          </Button>
        ) : null}
      </div>
    );
  });
}
