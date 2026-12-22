import { describe, expect, it } from "vitest";
import { customerAccountsSchema } from "@/lib/admin/content-schemas";
import { DEFAULT_CUSTOMER_ACCOUNTS, mergeCustomerAccounts } from "@/lib/customer-accounts";
import { alertSeenKey, isNotifyRequest, notifyMessage, voiceLine } from "@/lib/date-alerts";

describe("date alerts", () => {
  it("a Notify me request is recognised by its fixed opening line", () => {
    expect(isNotifyRequest(notifyMessage("Hampi Boulders"))).toBe(true);
    expect(notifyMessage("Hampi Boulders")).toBe("Notify me when new dates open for Hampi Boulders.");
    expect(isNotifyRequest("Can we book a private car?")).toBe(false);
  });
  it("the spoken line carries the trip name", () => {
    expect(voiceLine("New dates for {trip}!", "Kodagu")).toBe("New dates for Kodagu!");
  });
  it("each opening is announced once: a new date is a new announcement", () => {
    const a = { tripId: "t1", next: { departureId: "d1", startDate: "", endDate: "", seatsLabel: "" } };
    expect(alertSeenKey(a)).not.toBe(alertSeenKey({ ...a, next: { ...a.next, departureId: "d2" } }));
  });
  it("settings saved before alerts existed get alerts, sound and voice on; broken values fall back", () => {
    const s = mergeCustomerAccounts({ enabled: true, welcomeNote: "Hi" });
    expect(s).toMatchObject({ dateAlerts: true, alertSound: true, alertVoice: true, soundStyle: "chime", visitorControls: true });
    expect(mergeCustomerAccounts({ soundStyle: "siren", voiceEn: "   " })).toMatchObject({ soundStyle: "chime", voiceEn: DEFAULT_CUSTOMER_ACCOUNTS.voiceEn });
  });
  it("Admin saves the alert settings, and refuses an empty spoken message", () => {
    expect(customerAccountsSchema.safeParse(DEFAULT_CUSTOMER_ACCOUNTS).success).toBe(true);
    expect(customerAccountsSchema.safeParse({ ...DEFAULT_CUSTOMER_ACCOUNTS, voiceEn: "" }).success).toBe(false);
  });
});
