"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { AssistantForm } from "@/components/admin/AssistantForm";
import { HomePageForm } from "@/components/admin/HomePageForm";
import { KannadaForm } from "@/components/admin/KannadaForm";
import { Notice, Panel, useAdminContent } from "@/components/admin/kit";
import { DEFAULT_DEVELOPER_CREDIT_URL, isHttpsUrl, mergeDeveloperCredit } from "@/lib/developer-credit";
import { MAX_TICKER_LINES, MAX_TICKER_TEXT, mergeAdTicker } from "@/lib/ad-ticker";
import { MAX_WELCOME_NOTE } from "@/lib/customer-accounts";
import { cleanAdsId, cleanAdsLabel, cleanMeasurementId, cleanVerificationCode, mergeAnalyticsSettings } from "@/lib/analytics";
import type { SiteSettings } from "@/lib/types";

type Editor = ReturnType<typeof useAdminContent>;
type Tab = "home" | "assistant" | "kannada" | "brand" | "social" | "policy" | "faqs" | "legal" | "credit" | "analytics" | "ticker";

const TABS: { key: Tab; label: string }[] = [
  { key: "home", label: "Home page" },
  { key: "assistant", label: "Chat guide" },
  { key: "kannada", label: "Kannada (ಕನ್ನಡ)" },
  { key: "brand", label: "Brand & contact" },
  { key: "social", label: "Social & WhatsApp" },
  { key: "policy", label: "Booking rules" },
  { key: "faqs", label: "FAQs" },
  { key: "legal", label: "Legal pages" },
  { key: "credit", label: "Footer credit" },
  { key: "analytics", label: "Analytics" },
  { key: "ticker", label: "Top ad strip" },
];

/** Website words, contact details, booking rules, FAQs and legal text. */
export function SiteContentManager({ editor }: { editor: Editor }) {
  const { content } = editor;
  const [tab, setTab] = useState<Tab>("home");
  if (!content) return <p className="text-sm text-stone-600">Loading…</p>;
  const canEdit = content.editable && (content.actorRole === "owner" || content.actorRole === "ops");

  return (
    <Panel title="Website text & policies" description="Home page sections and categories, the chat guide and its customer care number, brand words, booking rules, FAQs and legal text. Changes show on the website on the next page load. Every save is kept in the audit log.">
      {!content.editable && <Banner status="warning" title="Preview mode is read-only" collapsible={false} />}
      <nav className="flex gap-1 overflow-x-auto border-b border-stone-200" aria-label="Website sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`shrink-0 border-b-2 px-3 py-2 text-sm font-semibold ${
              tab === t.key ? "border-copper-600 text-forest-900" : "border-transparent text-stone-600 hover:text-forest-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "home" && (
        <HomePageForm key="h" initial={content.settings.homePage} trips={content.trips.map((t) => t.trip)} save={editor.save} canEdit={canEdit} />
      )}
      {tab === "assistant" && (
        <AssistantForm
          key="a"
          initial={content.settings.assistant}
          aiReady={Boolean(content.assistantAiReady)}
          whatsappNumber={content.settings.socialLinks?.whatsappNumber ?? ""}
          save={editor.save}
          canEdit={canEdit}
        />
      )}
      {tab === "kannada" && (
        <KannadaForm
          key="k"
          settings={content.settings as unknown as Record<string, unknown>}
          trips={content.trips as unknown as Parameters<typeof KannadaForm>[0]["trips"]}
          saved={content.settings.translationsKn ?? {}}
          save={editor.save}
          canEdit={canEdit}
        />
      )}
      {tab === "brand" && <BrandForm key="b" initial={content.settings.brandIdentity} editor={editor} canEdit={canEdit} />}
      {tab === "social" && <SocialForm key="s" initial={content.settings.socialLinks} editor={editor} canEdit={canEdit} />}
      {tab === "policy" && <PolicyForm key="p" initial={content.settings.bookingPolicy} editor={editor} canEdit={canEdit} />}
      {tab === "faqs" && <FaqForm key="f" initial={content.settings.faqs} editor={editor} canEdit={canEdit} />}
      {tab === "legal" && <LegalForm key="l" initial={content.settings.legalDrafts} editor={editor} canEdit={canEdit} />}
      {tab === "credit" && (
        <DeveloperCreditForm key="c" initial={mergeDeveloperCredit(content.settings.developerCredit)} editor={editor} canEdit={canEdit} />
      )}
      {tab === "ticker" && <AdTickerForm key="tk" initial={mergeAdTicker(content.settings.adTicker)} editor={editor} canEdit={canEdit} />}
      {tab === "analytics" && <AnalyticsForm key="an" initial={mergeAnalyticsSettings(content.settings.analytics)} editor={editor} canEdit={canEdit} />}
    </Panel>
  );
}

function SaveBar({ editor, keyName, value, canEdit }: { editor: Editor; keyName: string; value: unknown; canEdit: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  if (!canEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-4">
      <Button
        variant="primary"
        label="Save"
        isLoading={busy}
        onClick={async () => {
          setBusy(true);
          const r = await editor.save("settings.save", { key: keyName, value });
          setBusy(false);
          setNotice(r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error });
        }}
      />
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
    </div>
  );
}

function BrandForm({ initial, editor, canEdit }: { initial: SiteSettings["brandIdentity"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextInput label="Brand name" value={f.brandName} isDisabled={!canEdit} onChange={(v) => set("brandName", v)} />
        <TextInput label="Base city" value={f.baseCity} isDisabled={!canEdit} onChange={(v) => set("baseCity", v)} />
        <div className="md:col-span-2">
          <TextInput
            label="Homepage headline"
            description='Use a full stop to split it: "Leave as strangers. Return as a story." → the second part glows orange.'
            value={f.headline}
            isDisabled={!canEdit}
            onChange={(v) => set("headline", v)}
          />
        </div>
        <div className="md:col-span-2">
          <TextArea label="Homepage sub-headline" rows={2} value={f.subheadline} isDisabled={!canEdit} onChange={(v) => set("subheadline", v)} />
        </div>
        <TextInput label="Support email" value={f.supportEmail} isDisabled={!canEdit} onChange={(v) => set("supportEmail", v)} />
        <TextInput label="WhatsApp (as shown)" placeholder="+91 98765 43210" value={f.whatsappDisplay} isDisabled={!canEdit} onChange={(v) => set("whatsappDisplay", v)} />
        <TextInput label="Support hours" placeholder="Mon–Sun, 9 AM – 7 PM" value={f.supportHours} isDisabled={!canEdit} onChange={(v) => set("supportHours", v)} />
        <TextInput label="Legal business name" value={f.legalEntityName} isDisabled={!canEdit} onChange={(v) => set("legalEntityName", v)} />
        <div className="md:col-span-2">
          <TextArea label="Registered address" rows={2} value={f.registeredAddress} isDisabled={!canEdit} onChange={(v) => set("registeredAddress", v)} />
        </div>
      </div>
      <Switch
        label="Some text is still a draft"
        description="Shows a small 'sample copy' note on the homepage until you switch it off."
        value={f.isCopyDraft}
        isDisabled={!canEdit}
        onChange={(v) => set("isCopyDraft", v)}
      />
      <SaveBar editor={editor} keyName="brand_identity" value={f} canEdit={canEdit} />
    </div>
  );
}

function SocialForm({ initial, editor, canEdit }: { initial: SiteSettings["socialLinks"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextInput label="Instagram page" placeholder="https://www.instagram.com/sanchari…" value={f.instagramUrl} isDisabled={!canEdit} onChange={(v) => setF({ ...f, instagramUrl: v.trim() })} />
        <TextInput label="YouTube channel" placeholder="https://www.youtube.com/@…" value={f.youtubeUrl} isDisabled={!canEdit} onChange={(v) => setF({ ...f, youtubeUrl: v.trim() })} />
        <TextInput label="Facebook page" placeholder="https://www.facebook.com/…" value={f.facebookUrl} isDisabled={!canEdit} onChange={(v) => setF({ ...f, facebookUrl: v.trim() })} />
        <TextInput
          label="WhatsApp chat number"
          description="91 + 10-digit mobile. Turns on the green 'Ask on WhatsApp' button on every page."
          placeholder="919876543210"
          value={f.whatsappNumber}
          isDisabled={!canEdit}
          onChange={(v) => setF({ ...f, whatsappNumber: v.replace(/\D/g, "") })}
        />
        <div className="md:col-span-2">
          <TextInput
            label="WhatsApp channel link"
            description="In WhatsApp: Updates → your channel → Share → Copy link. Turns on 'Follow on WhatsApp' buttons in the footer, trip pages and My Booking."
            placeholder="https://whatsapp.com/channel/…"
            value={f.whatsappChannelUrl ?? ""}
            isDisabled={!canEdit}
            onChange={(v) => setF({ ...f, whatsappChannelUrl: v.trim() })}
          />
        </div>
      </div>
      <SaveBar editor={editor} keyName="social_links" value={f} canEdit={canEdit} />
    </div>
  );
}

function PolicyForm({ initial, editor, canEdit }: { initial: SiteSettings["bookingPolicy"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="space-y-4">
      <Banner
        status="info"
        title="New rules apply to new bookings"
        description="Each booking keeps the cancellation rules it was made under."
        collapsible={false}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <NumberInput label="Seat hold while paying (minutes)" description="5–60" value={f.holdMinutes} isDisabled={!canEdit} onChange={(v) => set("holdMinutes", Math.round(v))} />
        <NumberInput label="GST / tax rate (%)" value={f.taxRatePercent} isDisabled={!canEdit} onChange={(v) => set("taxRatePercent", v)} />
        <TextInput label="Tax note shown at checkout" value={f.gstIncludedOrNote} isDisabled={!canEdit} onChange={(v) => set("gstIncludedOrNote", v)} />
        <NumberInput
          label="Comfort decision (hours before)"
          value={f.preferenceDecisionHoursBefore}
          isDisabled={!canEdit}
          onChange={(v) => set("preferenceDecisionHoursBefore", Math.round(v))}
        />
        <TextInput label="Policy version" description="Change it when the rules change." value={f.policyVersion} isDisabled={!canEdit} onChange={(v) => set("policyVersion", v)} />
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold text-ink-900">Cancellation & refund slabs</h3>
        {f.cancellationSlabs.map((slab, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-stone-200 bg-white p-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
            <TextInput
              label="When"
              value={slab.label}
              isDisabled={!canEdit}
              onChange={(v) => set("cancellationSlabs", f.cancellationSlabs.map((s, j) => (j === i ? { ...s, label: v } : s)))}
            />
            <TextInput
              label="Refund"
              value={slab.refundNote}
              isDisabled={!canEdit}
              onChange={(v) => set("cancellationSlabs", f.cancellationSlabs.map((s, j) => (j === i ? { ...s, refundNote: v } : s)))}
            />
            {canEdit && (
              <Button
                size="sm"
                variant="ghost"
                label="Remove"
                isIconOnly
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => set("cancellationSlabs", f.cancellationSlabs.filter((_, j) => j !== i))}
              />
            )}
          </div>
        ))}
        {canEdit && f.cancellationSlabs.length < 8 && (
          <Button
            size="sm"
            label="Add slab"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => set("cancellationSlabs", [...f.cancellationSlabs, { label: "", refundNote: "" }])}
          />
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <TextArea label="Room sharing policy" rows={4} value={f.roomPolicySummary} isDisabled={!canEdit} onChange={(v) => set("roomPolicySummary", v)} />
        <TextArea label="Vehicle & luggage policy" rows={4} value={f.vehiclePolicySummary} isDisabled={!canEdit} onChange={(v) => set("vehiclePolicySummary", v)} />
      </div>
      <SaveBar editor={editor} keyName="booking_policy" value={{ ...f, maxGroupSize: 6 }} canEdit={canEdit} />
    </div>
  );
}

function FaqForm({ initial, editor, canEdit }: { initial: SiteSettings["faqs"]; editor: Editor; canEdit: boolean }) {
  const [items, setItems] = useState(initial);
  const move = (i: number, d: number) =>
    setItems((all) => {
      const next = all.slice();
      const t = i + d;
      if (t < 0 || t >= next.length) return next;
      [next[i], next[t]] = [next[t], next[i]];
      return next;
    });
  return (
    <div className="space-y-3">
      {items.map((q, i) => (
        <div key={q.id} className="space-y-2 rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-600">Question {i + 1}</span>
            {canEdit && (
              <span className="flex gap-1">
                <Button size="sm" variant="ghost" label="Move up" isIconOnly icon={<ArrowUp className="h-4 w-4" />} isDisabled={i === 0} onClick={() => move(i, -1)} />
                <Button size="sm" variant="ghost" label="Move down" isIconOnly icon={<ArrowDown className="h-4 w-4" />} isDisabled={i === items.length - 1} onClick={() => move(i, 1)} />
                <Button size="sm" variant="ghost" label="Remove" isIconOnly icon={<Trash2 className="h-4 w-4" />} onClick={() => setItems(items.filter((_, j) => j !== i))} />
              </span>
            )}
          </div>
          <TextInput label="Question" value={q.question} isDisabled={!canEdit} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, question: v } : x)))} />
          <TextArea label="Answer" rows={3} value={q.answer} isDisabled={!canEdit} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, answer: v } : x)))} />
        </div>
      ))}
      {canEdit && items.length < 30 && (
        <Button
          label="Add question"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setItems([...items, { id: `faq-${Date.now().toString(36)}`, question: "", answer: "" }])}
        />
      )}
      <SaveBar editor={editor} keyName="faqs" value={items} canEdit={canEdit} />
    </div>
  );
}

function AdTickerForm({ initial, editor, canEdit }: { initial: SiteSettings["adTicker"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const setLine = (i: number, patch: Partial<SiteSettings["adTicker"]["lines"][number]>) =>
    setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  return (
    <div className="space-y-4">
      <Banner
        status="info"
        title="The moving strip above the menu, on every page"
        description="It runs two things, one after another in an endless loop: every live offer whose place is “Top bar on every page” (make those in Offers & ads, with badge, button and end date), and your own short lines below. Visitors can pause it, tap a line to open its link, or close it."
        collapsible={false}
      />
      <Switch label="Show the moving strip" description="Off hides the strip everywhere, whatever offers are live." value={f.enabled} isDisabled={!canEdit} onChange={(v) => setF({ ...f, enabled: v })} />
      <Selector
        label="Speed"
        value={f.speed}
        onChange={(v) => setF({ ...f, speed: v as SiteSettings["adTicker"]["speed"] })}
        options={[
          { value: "slow", label: "Slow (easy to read)" },
          { value: "normal", label: "Normal" },
          { value: "fast", label: "Fast" },
        ]}
      />
      <div className="space-y-3">
        <p className="text-sm font-semibold text-forest-900">Your own lines</p>
        <p className="text-xs text-stone-600">Short news or reminders, up to {MAX_TICKER_TEXT} characters each. Only say what is true today; remove a line when it is over.</p>
        {f.lines.map((l, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-stone-200 bg-white p-3 md:grid-cols-[1.4fr_1fr_auto] md:items-end">
            <div>
              {/* No silent cutting while typing (a pasted line used to lose its end mid-word): count and warn instead. */}
              <TextInput label={`Line ${i + 1}`} value={l.text} isDisabled={!canEdit} onChange={(v) => setLine(i, { text: v })} />
              <p className={`mt-1 text-xs ${l.text.trim().length > MAX_TICKER_TEXT ? "font-semibold text-red-700" : "text-stone-500"}`} aria-live="polite">
                {l.text.trim().length} / {MAX_TICKER_TEXT}
                {l.text.trim().length > MAX_TICKER_TEXT ? " — too long: shorten it, or it can't be saved." : ""}
              </p>
            </div>
            <TextInput label="Opens (optional)" placeholder="/trips or https://…" value={l.href} isDisabled={!canEdit} onChange={(v) => setLine(i, { href: v.trim() })} />
            {canEdit && <Button size="sm" variant="ghost" label="Remove" onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })} />}
          </div>
        ))}
        {canEdit && f.lines.length < MAX_TICKER_LINES && <Button size="sm" label="Add a line" onClick={() => setF({ ...f, lines: [...f.lines, { text: "", href: "" }] })} />}
      </div>
      <SaveBar editor={editor} keyName="ad_ticker" value={{ ...f, lines: f.lines.map((l) => ({ text: l.text.trim(), href: l.href.trim() })).filter((l) => l.text) }} canEdit={canEdit} />
    </div>
  );
}

/** Site-wide My Trips switches (shown in Admin → Customers → Everyone). */
export function CustomerAccountsForm({ initial, editor, canEdit }: { initial: SiteSettings["customerAccounts"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const locked = !canEdit || !f.enabled;
  const noSignIn = f.enabled && !f.allowPhone && !f.allowEmail;
  return (
    <div className="space-y-4">
      <Banner
        status="info"
        title="My Trips: every customer gets an account from their booking"
        description="No sign-up, password or code. Customers open My Trips with the phone number or email they booked with and see all their trips. On a new device, a phone or email alone shows only trip, dates, status and amounts; traveller details and changes open after they add the other one, or their booking ID."
        collapsible={false}
      />
      <Switch label="Customer accounts (My Trips)" description="Off: customers find one booking at a time with their booking ID and email, as before." value={f.enabled} isDisabled={!canEdit} onChange={(v) => set("enabled", v)} />
      <Switch label="Sign in with phone number" value={f.allowPhone} isDisabled={locked} onChange={(v) => set("allowPhone", v)} />
      <Switch label="Sign in with email" value={f.allowEmail} isDisabled={locked} onChange={(v) => set("allowEmail", v)} />
      {noSignIn && <Notice kind="error">Keep phone or email sign-in on, or customers cannot open their account.</Notice>}
      <Switch label="Open My Trips right after booking" description="The customer goes straight to their account with a booking success message." value={f.openAfterBooking} isDisabled={locked} onChange={(v) => set("openAfterBooking", v)} />
      <Switch label="Show cancelled and lapsed bookings" description="Off: the history lists only upcoming and completed trips." value={f.showClosed} isDisabled={locked} onChange={(v) => set("showClosed", v)} />
      <Switch label="Allow cancel and reschedule requests online" description="Also applies to the Find my booking page. Off: customers are asked to message you." value={f.allowChangeRequests} isDisabled={!canEdit} onChange={(v) => set("allowChangeRequests", v)} />
      <div>
        <TextInput label="Your own line under the success message (optional)" placeholder="Save our number so you don't miss trip updates." value={f.welcomeNote} isDisabled={locked} onChange={(v) => set("welcomeNote", v)} />
        <p className={`mt-1 text-xs ${f.welcomeNote.trim().length > MAX_WELCOME_NOTE ? "font-semibold text-red-700" : "text-stone-500"}`}>
          {f.welcomeNote.trim().length} / {MAX_WELCOME_NOTE}
        </p>
      </div>
      <div className="space-y-4 rounded-2xl border border-[#b9e3c6] bg-[#f2fbf5] p-4">
        <p className="text-sm font-semibold text-ink-900">Date alerts (Notify me)</p>
        <p className="text-xs text-stone-600">
          People who tap “Notify me” on a trip with no date see it in My Trips. When you add a date in Admin → Dates &amp; seats, their alert turns green with the date and a Book button, and plays a chime and a short spoken message once. The list of who is waiting is in Admin → Enquiries.
        </p>
        <Switch label="Date alerts in My Trips" value={f.dateAlerts} isDisabled={locked} onChange={(v) => set("dateAlerts", v)} />
        <Switch label="Play a sound when new dates open" value={f.alertSound} isDisabled={locked || !f.dateAlerts} onChange={(v) => set("alertSound", v)} />
        <Selector
          label="Sound"
          value={f.soundStyle}
          isDisabled={locked || !f.dateAlerts || !f.alertSound}
          onChange={(v) => set("soundStyle", v as typeof f.soundStyle)}
          options={[
            { value: "chime", label: "Bright chime (three notes)" },
            { value: "bell", label: "Bell (two notes)" },
            { value: "soft", label: "Soft (two low notes)" },
          ]}
        />
        <Switch label="Speak a short message too" description="In Kannada when the visitor uses the site in Kannada and their phone has a Kannada voice; otherwise in English." value={f.alertVoice} isDisabled={locked || !f.dateAlerts} onChange={(v) => set("alertVoice", v)} />
        <TextInput label="Spoken message in English ({trip} = the trip's name)" value={f.voiceEn} isDisabled={locked || !f.dateAlerts || !f.alertVoice} onChange={(v) => set("voiceEn", v)} />
        <TextInput label="Spoken message in Kannada ({trip} = the trip's name)" value={f.voiceKn} isDisabled={locked || !f.dateAlerts || !f.alertVoice} onChange={(v) => set("voiceKn", v)} />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            label="Hear it"
            isDisabled={!f.dateAlerts}
            onClick={() => {
              const line = f.voiceEn.replaceAll("{trip}", "Hampi Boulders");
              if (f.alertVoice && "speechSynthesis" in window) {
                const u = new SpeechSynthesisUtterance(line);
                u.lang = "en-IN";
                window.speechSynthesis.cancel();
                window.speechSynthesis.speak(u);
              }
            }}
          />
        </div>
        <Switch label="Visitors can switch the sound and voice off for themselves" value={f.visitorControls} isDisabled={locked || !f.dateAlerts} onChange={(v) => set("visitorControls", v)} />
      </div>
      <SaveBar editor={editor} keyName="customer_accounts" value={f} canEdit={canEdit} />
    </div>
  );
}

export function AnalyticsForm({ initial, editor, canEdit }: { initial: SiteSettings["analytics"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const id = cleanMeasurementId(f.gaMeasurementId);
  const ok = f.gaMeasurementId.trim() === "" || id !== "";
  return (
    <div className="space-y-4">
      <Banner
        status="info"
        title="See how many visitors become bookings"
        description="With a Google Analytics 4 measurement ID saved here, the website reports five steps: view_trip (a trip page was opened), select_seats (date or seats chosen), begin_checkout (seats held), purchase (payment reference sent or booking confirmed) and click_whatsapp. No names, phone numbers or emails are ever sent."
        collapsible={false}
      />
      <TextInput
        label="Google tag (gtag) or GA4 measurement ID"
        description="Paste the whole Google tag or just its G- ID: Google Analytics → Admin → Data streams → your website. Leave empty to keep analytics off: then nothing is loaded and nothing is sent."
        placeholder="G-XXXXXXXXXX"
        value={f.gaMeasurementId}
        isDisabled={!canEdit}
        onChange={(v) => setF({ ...f, gaMeasurementId: v.trim() })}
      />
      {!ok && <Notice kind="error">A measurement ID starts with G- followed by letters and numbers, for example G-AB12CD34EF.</Notice>}
      <p className="text-xs leading-relaxed text-stone-600">
        Booking conversion rate = confirmed bookings ÷ visitors × 100. In Google Analytics, mark <strong>purchase</strong> as a key event to see it. While
        an ID is saved, the Policies page tells visitors that anonymous usage statistics are collected.
      </p>
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-sm font-semibold text-forest-900">Search engine ownership</p>
        <p className="text-xs leading-relaxed text-stone-600">
          Proves to Google and Bing that this website is yours, so you can send them the sitemap and see which searches bring visitors. In Google Search
          Console, add the property <strong>https://www.sancharitrips.com</strong>, choose <strong>HTML tag</strong>, paste the tag or its code here, save,
          wait 5 minutes, then press Verify. Bing Webmaster Tools works the same way (HTML Meta Tag), or can import the site straight from Search Console.
        </p>
        <TextInput
          label="Google Search Console code"
          placeholder='<meta name="google-site-verification" content="…" />'
          value={f.googleSiteVerification}
          isDisabled={!canEdit}
          onChange={(v) => setF({ ...f, googleSiteVerification: v })}
        />
        {f.googleSiteVerification.trim() !== "" && !cleanVerificationCode(f.googleSiteVerification) && <Notice kind="error">That does not look like a Search Console code.</Notice>}
        <TextInput
          label="Bing Webmaster code"
          placeholder='<meta name="msvalidate.01" content="…" />'
          value={f.bingSiteVerification}
          isDisabled={!canEdit}
          onChange={(v) => setF({ ...f, bingSiteVerification: v })}
        />
        {f.bingSiteVerification.trim() !== "" && !cleanVerificationCode(f.bingSiteVerification) && <Notice kind="error">That does not look like a Bing code.</Notice>}
      </div>
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-sm font-semibold text-forest-900">Google Ads booking tracking</p>
        <p className="text-xs leading-relaxed text-stone-600">
          Counts every finished booking as a Google Ads conversion, so you can see which ads bring bookings. In Google Ads: Goals → Conversions → your
          “Purchase” action → Tag setup → Install the tag yourself. Copy the <strong>AW-…</strong> ID and the <strong>send_to</strong> value (or just its label).
        </p>
        <TextInput
          label="Google Ads tag ID"
          placeholder="AW-123456789"
          value={f.googleAdsId}
          isDisabled={!canEdit}
          onChange={(v) => setF({ ...f, googleAdsId: v.trim() })}
        />
        {f.googleAdsId.trim() !== "" && !cleanAdsId(f.googleAdsId) && <Notice kind="error">A Google Ads tag ID looks like AW-123456789.</Notice>}
        <TextInput
          label="Purchase conversion label"
          placeholder="AW-123456789/AbC-D_efG"
          value={f.googleAdsPurchaseLabel}
          isDisabled={!canEdit}
          onChange={(v) => setF({ ...f, googleAdsPurchaseLabel: v.trim() })}
        />
        {f.googleAdsPurchaseLabel.trim() !== "" && !cleanAdsLabel(f.googleAdsPurchaseLabel) && <Notice kind="error">That does not look like a conversion label.</Notice>}
      </div>
      <SaveBar
        editor={editor}
        keyName="analytics"
        value={{
          gaMeasurementId: id || f.gaMeasurementId.trim(),
          googleSiteVerification: cleanVerificationCode(f.googleSiteVerification),
          bingSiteVerification: cleanVerificationCode(f.bingSiteVerification),
          googleAdsId: cleanAdsId(f.googleAdsId),
          googleAdsPurchaseLabel: cleanAdsLabel(f.googleAdsPurchaseLabel),
        }}
        canEdit={canEdit}
      />
    </div>
  );
}

function DeveloperCreditForm({ initial, editor, canEdit }: { initial: SiteSettings["developerCredit"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const urlOk = f.url.trim() === "" || isHttpsUrl(f.url.trim());
  return (
    <div className="space-y-4">
      <Switch
        label="Show 'Designed & Developed by' credit in the footer"
        description="A small line with the developer's round badge at the very bottom of every website page."
        value={f.enabled}
        isDisabled={!canEdit}
        onChange={(v) => setF({ ...f, enabled: v })}
      />
      <TextInput
        label="Badge link"
        description="Opens in a new tab when a visitor taps the badge. Must start with https://. Leave empty for the default link."
        placeholder={DEFAULT_DEVELOPER_CREDIT_URL}
        value={f.url}
        isDisabled={!canEdit}
        onChange={(v) => setF({ ...f, url: v.trim() })}
      />
      {!urlOk && <Notice kind="error">Use a full https:// address, for example {DEFAULT_DEVELOPER_CREDIT_URL}</Notice>}
      <SaveBar editor={editor} keyName="developer_credit" value={f} canEdit={canEdit} />
    </div>
  );
}

function LegalForm({ initial, editor, canEdit }: { initial: SiteSettings["legalDrafts"]; editor: Editor; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  return (
    <div className="space-y-4">
      <Banner
        status="warning"
        title="Have a lawyer review these before going live"
        description="Payment and trip rules here are what customers agree to."
        collapsible={false}
      />
      <TextArea label="Terms" rows={6} value={f.termsSummary} isDisabled={!canEdit} onChange={(v) => setF({ ...f, termsSummary: v })} />
      <TextArea label="Privacy notice" rows={6} value={f.privacySummary} isDisabled={!canEdit} onChange={(v) => setF({ ...f, privacySummary: v })} />
      <TextArea label="Refunds" rows={5} value={f.refundSummary} isDisabled={!canEdit} onChange={(v) => setF({ ...f, refundSummary: v })} />
      <TextArea label="Safety" rows={5} value={f.safetySummary} isDisabled={!canEdit} onChange={(v) => setF({ ...f, safetySummary: v })} />
      <Switch
        label="Still waiting for owner / lawyer review"
        description="Shows a 'draft' label on the policies page while on."
        value={f.ownerReviewRequired}
        isDisabled={!canEdit}
        onChange={(v) => setF({ ...f, ownerReviewRequired: v })}
      />
      <SaveBar editor={editor} keyName="legal_drafts" value={f} canEdit={canEdit} />
    </div>
  );
}
