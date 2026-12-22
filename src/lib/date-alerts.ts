/**
 * Date alerts ("Notify me"): a visitor leaves their WhatsApp number (and, if they like, an email)
 * on a trip with no open date. The request is kept as an enquiry with a fixed opening line, so the
 * team sees it in Admin → Enquiries as before. My Trips shows each request as an alert; the moment
 * the trip has a bookable date again, the alert turns green with the date, seats, price and a
 * Book button, and (once per opening) plays a chime and speaks a short message.
 * Client-safe: no secrets here.
 */
export const NOTIFY_PREFIX = "Notify me when new dates open for";
export const notifyMessage = (tripTitle: string) => `${NOTIFY_PREFIX} ${tripTitle}.`;
export const isNotifyRequest = (message: string) => message.startsWith(NOTIFY_PREFIX);

export interface DateAlert {
  /** The trip: one alert per trip, however often the visitor asked. */
  tripId: string;
  tripTitle: string;
  tripSlug: string;
  imageUrl: string;
  place: string;
  /** A bookable date is open now. */
  open: boolean;
  next: { departureId: string; startDate: string; endDate: string; seatsLabel: string } | null;
  fromPaise: number;
  askedAt: string;
}

export const SOUND_STYLES = ["chime", "bell", "soft"] as const;
export type SoundStyle = (typeof SOUND_STYLES)[number];
export const MAX_VOICE_TEXT = 160;
export const DEFAULT_VOICE_EN = "Good news! New dates are open for {trip}. Book your seat now.";
export const DEFAULT_VOICE_KN = "ಸಿಹಿ ಸುದ್ದಿ! {trip} ಪ್ರವಾಸಕ್ಕೆ ಹೊಸ ದಿನಾಂಕಗಳು ತೆರೆದಿವೆ. ಈಗಲೇ ನಿಮ್ಮ ಸೀಟು ಕಾಯ್ದಿರಿಸಿ.";

/** The spoken line, with the trip's name in place of {trip}. */
export const voiceLine = (template: string, tripTitle: string) => template.replaceAll("{trip}", tripTitle).trim();

/** Seen alerts are remembered in this browser, so each opening is announced once. */
export const alertSeenKey = (a: Pick<DateAlert, "tripId" | "next">) => `${a.tripId}:${a.next?.departureId ?? ""}`;
