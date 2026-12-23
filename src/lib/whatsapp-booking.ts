import { formatINR } from "@/lib/currency";
import { formatTripDates } from "@/lib/trip-dates";
import type { PublicDepartureAvailability, Trip } from "@/lib/types";

/** Bookings taken over WhatsApp while online booking is paused: the ready-written message. */
export interface WhatsAppBooking {
  trip: Pick<Trip, "title" | "slug">;
  departure: Pick<PublicDepartureAvailability, "startDate" | "endDate" | "departureType"> | null;
  seats: number;
  wholeCar: boolean;
  pickup: string;
  totalPaise: number | null;
}

/** Named in the message, so the team sees at once what kind of date it is. */
const DATE_TYPE: Record<PublicDepartureAvailability["departureType"], string> = { open_batch: "", women_only: " (women-only date)", private_charter: " (private whole-car date)" };

export function whatsappBookingText(b: WhatsAppBooking): string {
  return [
    "Hi Sanchari team, I would like to book this trip:",
    `Trip: ${b.trip.title}`,
    b.departure ? `Date: ${formatTripDates(b.departure.startDate, b.departure.endDate, { weekday: true })}${DATE_TYPE[b.departure.departureType]}` : "Date: please suggest one",
    b.wholeCar ? "Seats: whole car" : `Seats: ${b.seats}`,
    ...(b.pickup ? [`Pickup: ${b.pickup}`] : []),
    ...(b.totalPaise ? [`Price on website: ${formatINR(b.totalPaise)}`] : []),
    `https://www.sancharitrips.com/trips/${b.trip.slug}`,
    "Please confirm my seats.",
  ].join("\n");
}

/** The same chat number, opening with this message. */
export const whatsappWithText = (url: string, text: string) => `${url.split("?")[0]}?text=${encodeURIComponent(text)}`;
