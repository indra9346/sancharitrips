"use server";

import { TripRows } from "@/components/TripRows";
import { getPublishedTripsWithDetails } from "@/lib/data/repository";
import type { TripWithDetails } from "@/lib/types";
import { getDestinationWeather } from "@/lib/weather-server";

/**
 * One home-page trip-type row, built when a visitor scrolls near it (components/home/LazyRow).
 * Keeps the first page load small: the row's heading and link are in the page from the start, the
 * cards follow here. Only published trips are ever returned, whatever slugs are asked for.
 */
export async function loadHomeRow(slugs: string[], label: string) {
  const wanted = (Array.isArray(slugs) ? slugs : []).filter((s) => typeof s === "string").slice(0, 60);
  const { trips } = await getPublishedTripsWithDetails();
  const bySlug = new Map(trips.map((t) => [t.trip.slug, t]));
  const list = wanted.map((s) => bySlug.get(s)).filter((t): t is TripWithDetails => Boolean(t));
  const weather = new Map(
    await Promise.all(
      list.map(async (t) => [t.trip.slug, await getDestinationWeather(t.trip.slug, t.trip.region, { timeoutMs: 2500, destination: t.trip.destination })] as const),
    ),
  );
  return <TripRows trips={list} section="homeTrips" label={String(label).slice(0, 80)} limit={12} weather={weather} soon={false} />;
}
