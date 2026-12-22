"use client";

import { CalendarDays, LayoutGrid, Search, X } from "lucide-react";
import { DepartureCalendar } from "@/components/DepartureCalendar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CardSection } from "@/components/CardSection";
import { SoonRow } from "@/components/SoonRow";
import { layout as defaultLayout, type CardLayout, type RowTiming } from "@/lib/card-looks";
import { TripCard } from "@/components/TripCard";
import { splitByDate } from "@/lib/trip-facts";
import { NoTripForPlace, PlaceFilterBanner, TripSearch, type TripSearchFilter } from "@/components/TripSearch";
import type { HomeCategory } from "@/lib/home-content";
import type { KarnatakaDistrict, KarnatakaPlace } from "@/lib/places/types";
import { readTripQuery, tripIdsForQuery, withoutTripQuery } from "@/lib/trip-query";
import type { TripWithDetails } from "@/lib/types";
import { isBookable } from "@/lib/departure-rules";
import { tripPriceInfo } from "@/lib/trip-price";
import { QUICK_FILTERS, TRIP_SORTS, applyQuickFilter, sortTrips, type QuickFilter, type TripSort } from "@/lib/trip-filters";

/** Budget per person, by the trip's "From" price (the same price its card shows). */
const BUDGETS = [
  { value: "all", label: "Any budget", min: 0, max: Infinity },
  { value: "under-3000", label: "Up to ₹3,000", min: 0, max: 300_000 },
  { value: "3000-5000", label: "₹3,000 to ₹5,000", min: 300_001, max: 500_000 },
  { value: "over-5000", label: "Above ₹5,000", min: 500_001, max: Infinity },
] as const;

const DURATIONS = [
  { value: "all", label: "Any length" },
  { value: "1", label: "1 day" },
  { value: "2", label: "2 days" },
  { value: "3", label: "3 days or more" },
] as const;

/** Only one of each group can be on: 1 Day or 2D/1N, Weekend or Weekday, Trek or Beach. */
const quickGroup = (f: QuickFilter) => (["one-day", "2d1n", "3d2n"].includes(f) ? "length" : ["weekend", "weekday"].includes(f) ? "days" : "kind");

const placeOf = (destination: string) => destination.split(",")[0].trim();
const SELECT = "h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-ink-900 sm:text-sm";

export function TripsCatalogClient({ trips, categories = [], timing = null, layout, soonLayout, initialView = "list" }: { trips: TripWithDetails[]; categories?: HomeCategory[]; timing?: RowTiming | null; layout?: CardLayout; soonLayout?: CardLayout; initialView?: "list" | "calendar" }) {
  /** List of trip cards, or the departure calendar (same trips, same filters). */
  const [view, setView] = useState<"list" | "calendar">(initialView);
  // Smart search (places + free text). Changing the key clears the box.
  const [search, setSearch] = useState<TripSearchFilter>({ kind: "none" });
  const [searchKey, setSearchKey] = useState(0);
  const [category, setCategory] = useState("all");
  const [destination, setDestination] = useState("all");
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]["value"]>("all");
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]["value"]>("all");
  /** "2027-01": only trips with an open date in that month. */
  const [month, setMonth] = useState("all");
  /** The URL has been read: from then on the filters are written back to it. */
  const [urlRead, setUrlRead] = useState(false);
  const [difficulty, setDifficulty] = useState("all");
  /** Quick filters: at most one per group (length, days of the week, kind of trip). */
  const [quick, setQuick] = useState<QuickFilter[]>([]);
  const [sort, setSort] = useState<TripSort>("recommended");
  const [onlyPrivateEligible, setOnlyPrivateEligible] = useState(false);
  const [onlyWomenBatch, setOnlyWomenBatch] = useState(false);
  // /trips?q=… (links and Google's site search): the text filters the trips like the search box.
  const [urlQuery, setUrlQuery] = useState<string | null>(null);
  const [urlPlaceData, setUrlPlaceData] = useState<{ places: readonly KarnatakaPlace[]; districts: readonly KarnatakaDistrict[] } | null>(null);

  // Read in the browser so the page stays cached and its canonical stays /trips.
  useEffect(() => {
    const q = readTripQuery(window.location.search);
    if (!q) return;
    setUrlQuery(q);
    // Place names ("Abbey Falls") need the place list: the same chunk the search box loads.
    import("@/lib/places/karnataka-places")
      .then((m) => setUrlPlaceData({ places: m.KARNATAKA_PLACES, districts: m.KARNATAKA_DISTRICTS }))
      .catch(() => {
        /* the trips' own words still match */
      });
  }, []);

  /** Forget ?q= (also in the address bar, other filters stay). */
  const dropUrlQuery = useCallback(() => {
    setUrlQuery(null);
    if (new URLSearchParams(window.location.search).has("q")) {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(window.history.state, "", `${pathname}${withoutTripQuery(search)}${hash}`);
    }
  }, []);

  // Typing in the box (or picking a place) replaces the ?q= text.
  const onSearchChange = useCallback(
    (filter: TripSearchFilter) => {
      setSearch(filter);
      if (filter.kind !== "none") dropUrlQuery();
    },
    [dropUrlQuery]
  );

  // "Book the whole car" links land here with ?mode=private (read in the browser so the page stays cached).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    if (mode === "private") setOnlyPrivateEligible(true);
    if (mode === "women") setOnlyWomenBatch(true);
    const cat = params.get("category");
    if (cat && categories.some((c) => c.id === cat)) setCategory(cat);
    // Links such as /trips?type=weekend or /trips?type=trek&sort=date.
    const types = QUICK_FILTERS.filter((f) => params.getAll("type").includes(f.id)).map((f) => f.id);
    if (types.length > 0) setQuick(types);
    const wantedSort = TRIP_SORTS.find((s) => s.value === params.get("sort"));
    if (wantedSort) setSort(wantedSort.value);
    const m = params.get("month");
    if (m && /^\d{4}-\d{2}$/.test(m)) setMonth(m);
    for (const [key, set] of [
      ["to", setDestination],
      ["budget", setBudget as (v: string) => void],
      ["level", setDifficulty],
    ] as const) {
      const v = params.get(key);
      if (v) set(v);
    }
    const v = params.get("view");
    if (v === "calendar" || v === "list") setView(v);
    setUrlRead(true);
  }, [categories]);

  // Only categories that have at least one published trip get a chip.
  const liveCategories = useMemo(
    () => categories.filter((c) => trips.some((t) => c.tripSlugs.includes(t.trip.slug))),
    [categories, trips]
  );

  const destinations = useMemo(() => Array.from(new Set(trips.map((t) => placeOf(t.trip.destination)))).sort((a, b) => a.localeCompare(b)), [trips]);
  // Only the choices that match at least one trip are offered, so no single filter empties the page.
  const budgets = useMemo(
    () =>
      BUDGETS.filter(
        (b) =>
          b.value === "all" ||
          trips.some((t) => {
            const from = tripPriceInfo(t.trip, t.departures).fromPaise;
            return from >= b.min && from <= b.max;
          })
      ),
    [trips]
  );
  const difficulties = useMemo(() => (["Easy", "Moderate", "Difficult"] as const).filter((d) => trips.some((t) => t.trip.difficulty === d)), [trips]);
  // Months that have at least one open date, nearest first.
  const months = useMemo(() => {
    const keys = new Set(trips.flatMap((t) => t.departures.filter((d) => isBookable(d)).map((d) => d.startDate.slice(0, 7))));
    return [...keys].sort().map((value) => ({
      value,
      label: new Date(`${value}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }),
    }));
  }, [trips]);

  // The filters live in the address too, so a filtered list can be shared or reopened.
  useEffect(() => {
    if (!urlRead) return;
    const p = new URLSearchParams(window.location.search);
    const put = (k: string, v: string, none = "all") => (v === none ? p.delete(k) : p.set(k, v));
    put("category", category);
    put("month", month);
    put("to", destination);
    put("budget", budget);
    put("level", difficulty);
    put("sort", sort, "recommended");
    put("view", view, initialView);
    p.delete("type");
    for (const q of quick) p.append("type", q);
    const next = p.toString();
    if (next !== window.location.search.replace(/^\?/, "")) window.history.replaceState(window.history.state, "", `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`);
  }, [urlRead, category, month, destination, budget, difficulty, sort, quick]);

  // The button that cleared the search (in the place banner, the no-trip card or the empty box)
  // goes away, so focus moves on purpose: back to the search box on a mouse/keyboard device, or
  // to the results on a phone (focusing the box there would pop up the keyboard).
  const [focusSearchBox, setFocusSearchBox] = useState(false);
  const [focusResultsTick, setFocusResultsTick] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  const clearSearch = () => {
    const finePointer = Boolean(window.matchMedia?.("(pointer: fine)").matches);
    setFocusSearchBox(finePointer);
    if (!finePointer) setFocusResultsTick((n) => n + 1);
    setSearchKey((k) => k + 1);
    setSearch({ kind: "none" });
    dropUrlQuery();
  };

  useEffect(() => {
    if (focusResultsTick > 0) resultsRef.current?.focus();
  }, [focusResultsTick]);

  const urlQueryIds = useMemo(
    () => (urlQuery ? new Set(tripIdsForQuery(urlQuery, trips, urlPlaceData)) : null),
    [urlQuery, trips, urlPlaceData]
  );
  const searchIds = useMemo(() => (search.kind === "none" ? urlQueryIds : new Set(search.tripIds)), [search, urlQueryIds]);
  const showUrlQuery = search.kind === "none" && urlQuery !== null;

  const filtered = useMemo(() => {
    const cat = liveCategories.find((c) => c.id === category);
    const fits = trips.flatMap((item) => {
      let kept: TripWithDetails | null = item;
      for (const f of quick) kept = kept && applyQuickFilter(kept, f);
      return kept ? [kept] : [];
    });
    const inMonth = fits.flatMap((item) => {
      if (month === "all") return [item];
      const departures = item.departures.filter((d) => isBookable(d) && d.startDate.slice(0, 7) === month);
      return departures.length > 0 ? [{ ...item, departures }] : [];
    });
    const list = inMonth.filter((item) => {
      if (cat && !cat.tripSlugs.includes(item.trip.slug)) return false;
      if (destination !== "all" && placeOf(item.trip.destination) !== destination) return false;
      if (difficulty !== "all" && item.trip.difficulty !== difficulty) return false;
      if (duration !== "all" && (duration === "3" ? item.trip.durationDays < 3 : item.trip.durationDays !== Number(duration))) return false;
      if (budget !== "all") {
        const range = BUDGETS.find((b) => b.value === budget);
        const from = tripPriceInfo(item.trip, item.departures).fromPaise;
        if (range && (from < range.min || from > range.max)) return false;
      }
      if (
        onlyPrivateEligible &&
        !item.departures.some((d) => d.seatsTaken === 0 && isBookable(d))
      ) {
        return false;
      }
      if (
        onlyWomenBatch &&
        !item.departures.some((d) => d.departureType === "women_only" && isBookable(d))
      ) {
        return false;
      }
      // Search: trips that go to the chosen place, or whose text (itinerary too) matches.
      if (searchIds && !searchIds.has(item.trip.id)) return false;
      return true;
    });
    return sortTrips(list, sort);
  }, [quick, sort, trips, searchIds, destination, budget, duration, difficulty, onlyPrivateEligible, onlyWomenBatch, category, liveCategories, month]);
  // Trips with a date open keep the chosen order; trips with none move to "Re-opening soon".
  const split = useMemo(() => {
    const later = new Set(splitByDate(filtered).later);
    return { open: filtered.filter((t) => !later.has(t)), later: filtered.filter((t) => later.has(t)) };
  }, [filtered]);

  const filtersOn = month !== "all" || destination !== "all" || budget !== "all" || duration !== "all" || difficulty !== "all" || onlyPrivateEligible || onlyWomenBatch || category !== "all" || quick.length > 0;
  // A type with no trip right now is greyed out instead of leading to an empty page.
  const available = useMemo(() => new Set(QUICK_FILTERS.filter((f) => trips.some((t) => applyQuickFilter(t, f.id))).map((f) => f.id)), [trips]);
  const resetFilters = () => {
    setMonth("all");
    setQuick([]);
    setCategory("all");
    setDestination("all");
    setBudget("all");
    setDuration("all");
    setDifficulty("all");
    setOnlyPrivateEligible(false);
    setOnlyWomenBatch(false);
  };

  // "2 trips go to Abbey Falls" / "No trip to Hampi yet" (Kannada in patterns.ts).
  const placeResult =
    search.kind !== "place"
      ? ""
      : search.tripIds.length === 0
        ? `No trip to ${search.place.name} yet`
        : `${filtered.length} ${filtered.length === 1 ? "trip goes" : "trips go"} to ${search.place.name}`;

  return (
    <div id="all-trips" className="scroll-mt-24 space-y-6">
      {liveCategories.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Trip categories">
          <button
            type="button"
            onClick={() => setCategory("all")}
            aria-pressed={category === "all"}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
              category === "all" ? "border-forest-900 bg-forest-900 text-white" : "border-stone-300 bg-white text-forest-900 hover:border-forest-700"
            }`}
          >
            All trips
          </button>
          {liveCategories.map((c) => {
            const on = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(on ? "all" : c.id)}
                aria-pressed={on}
                title={c.description}
                className={`theme-${c.theme} shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  on ? "border-transparent bg-[var(--th)] text-white" : "th-chip hover:brightness-95"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="sec-route rounded-2xl border border-stone-200 p-4 shadow-[var(--shadow-soft)] sm:p-5">
        <TripSearch key={searchKey} trips={trips} onFilterChange={onSearchChange} autoFocus={focusSearchBox} />

        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Quick filters">
          {QUICK_FILTERS.map((f) => {
            const on = quick.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                disabled={!on && !available.has(f.id)}
                onClick={() => setQuick((q) => (on ? q.filter((x) => x !== f.id) : [...q.filter((x) => quickGroup(x) !== quickGroup(f.id)), f.id]))}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-500 ${
                  on ? "border-forest-900 bg-forest-900 text-white" : "border-stone-300 bg-white text-forest-900 hover:border-forest-700"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-5">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-600">Destination</span>
            <select value={destination} onChange={(e) => setDestination(e.target.value)} className={SELECT}>
              <option value="all">Anywhere</option>
              {destinations.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-600">Budget per person</span>
            <select value={budget} onChange={(e) => setBudget(e.target.value as typeof budget)} className={SELECT}>
              {budgets.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-600">Month</span>
            <select value={month} onChange={(e) => setMonth(e.target.value)} className={SELECT}>
              <option value="all">Any month</option>
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-600">Difficulty</span>
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={SELECT}>
              <option value="all">Any difficulty</option>
              {difficulties.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label className="col-span-2 block md:col-span-1">
            <span className="mb-1 block text-xs font-semibold text-stone-600">Sort by</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as TripSort)} className={SELECT}>
              {TRIP_SORTS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-forest-900">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={onlyPrivateEligible} onChange={(e) => setOnlyPrivateEligible(e.target.checked)} className="h-5 w-5 accent-forest-900" />
            Whole car can be booked
          </label>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={onlyWomenBatch} onChange={(e) => setOnlyWomenBatch(e.target.checked)} className="h-5 w-5 accent-forest-900" />
            Women-only dates
          </label>

          {filtersOn && (
            <button type="button" onClick={resetFilters} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 text-xs font-semibold text-forest-900">
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
      </div>

      {/* One live region that is always on the page, so the place result is announced reliably. */}
      <p className="sr-only" aria-live="polite">
        {placeResult}
      </p>

      {search.kind === "place" && search.tripIds.length > 0 && (
        <PlaceFilterBanner place={search.place} onClear={clearSearch} />
      )}

      {showUrlQuery && (
        <div className="flex items-center gap-3 rounded-2xl border border-forest-700/20 bg-lagoon-100/70 py-1 pl-4 pr-1">
          <Search className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <p className="min-w-0 flex-1 py-2 text-sm font-semibold text-forest-900">
            <span>Showing trips for</span> <span data-no-translate>“{urlQuery}”</span>
          </p>
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Show all trips"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-900 hover:bg-white/70"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {filtered.length > 0 && !(search.kind === "place" && search.tripIds.length === 0) ? (
          <p className="text-sm font-semibold text-stone-600" aria-live="polite">
            {filtered.length === trips.length ? `All ${trips.length} trips` : `${filtered.length} of ${trips.length} trips`}
          </p>
        ) : (
          <span />
        )}
        <div role="group" aria-label="Show trips as" className="inline-flex rounded-full border border-stone-300 bg-white p-1">
          {(
            [
              ["list", "List", LayoutGrid],
              ["calendar", "Calendar", CalendarDays],
            ] as const
          ).map(([v, label, Icon]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${view === v ? "bg-forest-900 text-white" : "text-forest-900 hover:bg-lagoon-100"}`}>
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div ref={resultsRef} tabIndex={-1} role="region" aria-label="Trip results" className="scroll-mt-24 rounded-2xl outline-none">
      {/* A new set of results (filter, sort, search, view) eases in instead of jumping. */}
      <div key={`${view}|${category}|${month}|${destination}|${budget}|${difficulty}|${sort}|${quick.join()}|${onlyPrivateEligible}|${onlyWomenBatch}|${filtered.length}|${search.kind}`} className="results-swap">
      {search.kind === "place" && search.tripIds.length === 0 ? (
        <NoTripForPlace place={search.place} onClear={clearSearch} planHref="#ask" />
      ) : filtered.length === 0 ? (
        <div className="sec-kolam rounded-2xl border border-dashed border-stone-300 p-10 text-center">
          <p className="font-display text-lg font-semibold text-forest-900">No trip matches these filters</p>
          <p className="mt-1 text-sm text-stone-600">Clear a filter, or ask us below for the trip you have in mind.</p>
          <button
            type="button"
            onClick={() => {
              clearSearch();
              resetFilters();
            }}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-forest-900 px-5 text-sm font-semibold text-cream-50"
          >
            Show all trips
          </button>
        </div>
      ) : (
        view === "calendar" ? (
          <DepartureCalendar trips={filtered} />
        ) : (
        <div className="space-y-10">
          {split.open.length > 0 && (
            <CardSection layout={layout ?? defaultLayout({ format: "grid", desktopCols: 4 })} label="Trip results" timing={timing}>
              {split.open.map((item) => (
                <TripCard key={item.trip.id} item={item} compact />
              ))}
            </CardSection>
          )}
          {split.later.length > 0 && <SoonRow trips={split.later} timing={timing} layout={soonLayout} />}
        </div>
        )
      )}
      </div>
      </div>
    </div>
  );
}

