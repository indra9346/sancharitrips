"use client";

import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ArrowUp, Copy, Monitor, Plus, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MediaSlot, type MediaNotice } from "@/components/admin/SiteMediaManager";
import { DateTimeField, LinesField, Notice, Panel, useAdminContent } from "@/components/admin/kit";
import { StripMaker } from "@/components/admin/StripMaker";
import { LinkField } from "@/components/admin/LinkField";
import { FestivalBannerCard, festivalVars } from "@/components/festival/FestivalBanner";
import { FestivalFalling, FestivalGarland, FestivalPattern, FestivalWatermark } from "@/components/festival/FestivalDecor";
import { FestivalLineView, FestivalStripView, plate } from "@/components/festival/FestivalStrip";
import { FestivalPopupCard } from "@/components/festival/FestivalPopup";
import { emblemUrl } from "@/lib/festival-art";
import {
  AMOUNTS,
  MAX_CHIPS,
  MAX_THEMES,
  PAGE_KEYS,
  PAGE_LABELS,
  PRESETS,
  STRIPS,
  STRIP_IDS,
  blankTheme,
  liveTheme,
  mediaKind,
  mergeFestivalSettings,
  stripFiles,
  stripScene,
  themeFromPreset,
  themeStatus,
  whiteContrast,
  type FestivalMedia,
  type FestivalSettings,
  type FestivalTheme,
  type StripId,
  type ThemeStatus,
  type Where,
} from "@/lib/festival-theme";

type Editor = ReturnType<typeof useAdminContent>;

const SAVE = "Save festival themes";
const STATUS: Record<ThemeStatus | "waiting", { text: string; cls: string }> = {
  live: { text: "Showing now", cls: "bg-[#dcf3e3] text-[#12603e]" },
  waiting: { text: "Live, but another theme is above it", cls: "bg-[#fff0cc] text-[#8a5200]" },
  scheduled: { text: "Scheduled", cls: "bg-lagoon-100 text-forest-900" },
  ended: { text: "Ended", cls: "bg-stone-200 text-stone-600" },
  off: { text: "Off", cls: "bg-stone-200 text-stone-600" },
};
const WHERE_OPTIONS = [
  { value: "home", label: "Home page only" },
  { value: "all", label: "All pages" },
  { value: "chosen", label: "Only the pages I choose" },
];
const TABS = [
  ["basics", "Dates & colours"],
  ["topbar", "Top bar"],
  ["decor", "Decorations"],
  ["style", "Cards & text"],
  ["banner", "Banner"],
  ["popup", "Pop-up"],
  ["watermark", "Watermark"],
] as const;
type Tab = (typeof TABS)[number][0];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
function datesText(t: FestivalTheme): string {
  if (t.startsAt && t.endsAt) return `${day(t.startsAt)} to ${day(t.endsAt)}`;
  if (t.startsAt) return `From ${day(t.startsAt)}`;
  if (t.endsAt) return `Until ${day(t.endsAt)}`;
  return "No dates: shows until you switch it off";
}

/** Width / height of a picture or video, so the website can keep the right space for it. */
function measure(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const kind = mediaKind(url);
    if (kind === "none") return resolve(null);
    if (kind === "youtube") return resolve(16 / 9);
    const done = (w: number, h: number) => resolve(w && h ? Math.min(8, Math.max(0.3, w / h)) : null);
    if (kind === "video") {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
      v.onerror = () => resolve(null);
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = () => resolve(null);
      img.src = url;
    }
  });
}

/** The ready-made festival films, as pictures to tap. */
function FilmPicker({ value, isDisabled, onPick, wide = false }: { value: string; isDisabled: boolean; onPick: (id: StripId) => void; wide?: boolean }) {
  return (
    <div className={`grid gap-2 ${wide ? "sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
      {STRIP_IDS.map((id) => (
        <button
          key={id}
          type="button"
          disabled={isDisabled}
          aria-pressed={value === id}
          onClick={() => onPick(id)}
          className={`overflow-hidden rounded-xl border bg-white text-left ${value === id ? "border-forest-900 ring-2 ring-forest-900" : "border-stone-200 hover:border-forest-900"}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wide ? stripFiles({ strip: id, url: "", phoneUrl: "", posterUrl: "" }).still : stripScene(id).still} alt="" loading="lazy" className={`w-full object-cover ${wide ? "h-12" : "aspect-video"}`} />
          <span className="block px-2.5 py-1.5 text-xs font-semibold text-ink-900">{STRIPS[id]}</span>
        </button>
      ))}
    </div>
  );
}

function MediaBoxes({ media, onChange, canEdit, onNotice, what }: { media: FestivalMedia; onChange: (m: FestivalMedia) => void; canEdit: boolean; onNotice: (n: MediaNotice) => void; what: string }) {
  const slot = { canEdit, onNotice, builtIn: "", emptyLabel: "Empty", clearLabel: "Remove", saveLabel: SAVE };
  const kind = mediaKind(media.url);
  // Measuring takes a moment: the result is added to what is in the form by then, not to what was.
  const latest = useRef({ media, onChange });
  useEffect(() => {
    latest.current = { media, onChange };
  });
  const setFile = (key: "url" | "phoneUrl", url: string) => {
    onChange({ ...media, [key]: url, [key === "url" ? "ratio" : "phoneRatio"]: null });
    void measure(url).then((ratio) => {
      const now = latest.current;
      if (ratio && now.media[key] === url) now.onChange({ ...now.media, [key === "url" ? "ratio" : "phoneRatio"]: ratio });
    });
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <MediaSlot
          {...slot}
          kind="any"
          label={`${what}: picture, GIF or video`}
          hint="Any shape. Pictures are made smaller by themselves. Videos: MP4, silent, under 20 MB."
          value={kind === "youtube" ? "" : media.url}
          emptyNote="Nothing yet. The festive colours and drawing show instead."
          onChange={(url) => setFile("url", url)}
        />
        <MediaSlot
          {...slot}
          kind="any"
          label="For phones (optional)"
          hint="A taller file for phones. Empty = the same file is used."
          value={media.phoneUrl}
          emptyNote="Phones use the file on the left."
          onChange={(url) => setFile("phoneUrl", url)}
        />
      </div>
      {canEdit && (
        <details className="rounded-2xl border border-stone-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold text-forest-900">Ready-made festival films</summary>
          <div className="mt-3">
            <FilmPicker
              value={STRIP_IDS.find((id) => stripScene(id).video === media.url || stripScene(id).still === media.url) ?? ""}
              isDisabled={!canEdit}
              onPick={(id) => onChange({ ...media, url: stripScene(id).video, phoneUrl: "", posterUrl: stripScene(id).still, ratio: 1.778, phoneRatio: null })}
            />
          </div>
        </details>
      )}
      <TextInput
        label="Or paste a link"
        description="A YouTube link, or any https:// picture, GIF or MP4 link."
        value={media.url}
        isDisabled={!canEdit}
        onChange={(url) => setFile("url", url.trim())}
      />
      {kind === "gif" && (
        <p className="rounded-xl bg-[#fff0cc] px-3 py-2 text-xs text-[#8a5200]">GIFs work, but they are heavy. The same clip as an MP4 video is about ten times smaller, sharper and also plays by itself.</p>
      )}
      {(kind === "video" || mediaKind(media.phoneUrl) === "video") && (
        <MediaSlot {...slot} kind="image" label="Still picture for the video" hint="Shows while the video loads, and for visitors who save data." value={media.posterUrl} emptyNote="Recommended for every video." onChange={(posterUrl) => onChange({ ...media, posterUrl })} />
      )}
      {media.url && (
        <TextInput label="What does it show?" description="Read aloud to blind visitors and used by Google. Leave empty if it is only decoration." value={media.alt} isDisabled={!canEdit} onChange={(alt) => onChange({ ...media, alt })} />
      )}
    </div>
  );
}

/** Admin → Festival themes: every festive thing on the website, with a live preview. */
export function FestivalManager({ editor, canEdit }: { editor: Editor; canEdit: boolean }) {
  const { content } = editor;
  const saved = useMemo(() => (content ? mergeFestivalSettings((content.settings as { festivalThemes?: unknown }).festivalThemes) : null), [content]);
  const [draft, setDraft] = useState<FestivalSettings | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("basics");
  const [phone, setPhone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MediaNotice>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const dirty = draft !== null;
  // Don't lose unsaved work by closing the tab.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!saved) return <p className="text-sm text-stone-600">Loading…</p>;
  const s = draft ?? saved;
  const live = s.enabled ? liveTheme(s.themes, now) : null;
  const theme = s.themes.find((t) => t.id === openId) ?? null;

  const change = (fn: (x: FestivalSettings) => FestivalSettings) => {
    setNotice(null);
    setDraft((d) => fn(d ?? saved));
  };
  const setThemes = (fn: (all: FestivalTheme[]) => FestivalTheme[]) => change((x) => ({ ...x, themes: fn(x.themes) }));
  const edit = (id: string, patch: Partial<FestivalTheme>) => setThemes((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const newId = (base: string) => {
    let id = base;
    for (let n = 2; s.themes.some((t) => t.id === id); n++) id = `${base.slice(0, 34)}-${n}`;
    return id;
  };
  function add(preset: string) {
    const id = newId(preset);
    const t = preset === "custom" ? { ...blankTheme(id), name: "My event" } : themeFromPreset(preset, id);
    setThemes((all) => [...all, t]);
    setAdding(false);
    setOpenId(id);
    setTab("basics");
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    const r = await editor.save("settings.save", { key: "festival_themes", value: s });
    setBusy(false);
    if (r.ok) {
      setDraft(null);
      setNotice({ kind: "ok", text: "Saved. The website shows it within a minute." });
    } else setNotice({ kind: "error", text: r.error });
  }

  return (
    <Panel
      title="Festival themes"
      description="Dress the website for a festival or an event: a moving film behind the top bar, festive words, decorations, cards and headings, a banner, a pop-up that collects enquiries, and a watermark. Each theme starts and ends by itself on the dates you set. Nothing changes on the website until you press Save."
      actions={canEdit && s.themes.length < MAX_THEMES && <Button variant="primary" label="Add a theme" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding((a) => !a)} />}
    >
      <Switch label="Festival themes on the website" description="Off hides every festive thing at once. Your themes stay saved." value={s.enabled} isDisabled={!canEdit} onChange={(enabled) => change((x) => ({ ...x, enabled }))} />

      {adding && (
        <div className="rounded-2xl border border-stone-200 bg-[#f7fbf9] p-4">
          <p className="text-sm font-semibold text-ink-900">Pick a ready-made look. You can change everything in it.</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {[...Object.entries(PRESETS), ["custom", { ...blankTheme(), name: "Start from empty" }] as const].map(([key, p]) => {
              const url = emblemUrl({ emblem: p.emblem, emblemUrl: "", colors: p.colors }, 128);
              return (
                <button key={key} type="button" onClick={() => add(key)} className="flex min-h-16 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-white transition hover:brightness-110" style={{ background: `linear-gradient(115deg, ${p.colors.from}, ${p.colors.to})` }}>
                  {url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" className="h-9 w-9 shrink-0" />
                  )}
                  {p.name}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-stone-600">Festivals such as Ugadi, Holi, Ganesha Chaturthi, Dasara and Deepavali move every year. The dates filled in are for the next one; check them with your calendar.</p>
        </div>
      )}

      <ul className="space-y-2.5">
        {s.themes.map((t, i) => {
          const st = !s.enabled ? "off" : themeStatus(t, now);
          const badge = STATUS[st === "live" && live?.id !== t.id ? "waiting" : st];
          const url = emblemUrl(t, 128);
          return (
            <li key={t.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 ${openId === t.id ? "border-forest-900 ring-1 ring-forest-900" : "border-stone-200"}`}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: `linear-gradient(115deg, ${t.colors.from}, ${t.colors.to})` }}>
                {url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt="" className="h-8 w-8 object-contain" />
                )}
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold text-ink-900">
                  {t.name} <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.text}</span>
                </p>
                <p className="text-xs text-stone-600">{datesText(t)}</p>
              </div>
              <Switch label="On" value={t.enabled} isDisabled={!canEdit} onChange={(enabled) => edit(t.id, { enabled })} />
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" label={openId === t.id ? "Close" : canEdit ? "Edit" : "View"} onClick={() => setOpenId((o) => (o === t.id ? null : t.id))} />
                {canEdit && i > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    label="Move up"
                    icon={<ArrowUp className="h-4 w-4" />}
                    onClick={() =>
                      setThemes((all) => {
                        const next = [...all];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        return next;
                      })
                    }
                  />
                )}
                {canEdit && s.themes.length < MAX_THEMES && (
                  <Button
                    size="sm"
                    variant="ghost"
                    label="Copy"
                    icon={<Copy className="h-4 w-4" />}
                    onClick={() => {
                      const id = newId(t.id);
                      setThemes((all) => [...all, { ...structuredClone(t), id, name: `${t.name} (copy)`.slice(0, 60), enabled: false }]);
                      setOpenId(id);
                    }}
                  />
                )}
                {canEdit &&
                  (confirmDelete === t.id ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      label="Yes, delete"
                      onClick={() => {
                        setThemes((all) => all.filter((x) => x.id !== t.id));
                        setConfirmDelete(null);
                      }}
                    />
                  ) : (
                    <Button size="sm" variant="ghost" label="Delete" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmDelete(t.id)} />
                  ))}
              </div>
            </li>
          );
        })}
        {s.themes.length === 0 && <li className="rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-600">No themes yet. Press “Add a theme” and pick a festival.</li>}
      </ul>
      {s.themes.length > 1 && <p className="text-xs text-stone-600">One theme shows at a time. If two are live together, the one higher in this list wins.</p>}

      {theme && (
        <div className="grid gap-5 rounded-2xl border border-stone-200 bg-[#f7fbf9] p-3 sm:p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Parts of the theme">
              {TABS.map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`min-h-10 rounded-full px-3.5 text-sm font-semibold ${tab === key ? "bg-forest-900 text-white" : "border border-stone-300 bg-white text-forest-900 hover:bg-lagoon-100"}`}>
                  {label}
                </button>
              ))}
            </div>
            <ThemeForm editor={editor} key={theme.id} t={theme} tab={tab} canEdit={canEdit} onNotice={setNotice} onChange={(patch) => edit(theme.id, patch)} />
          </div>
          <Preview t={theme} tab={tab} phone={phone} setPhone={setPhone} />
        </div>
      )}

      {canEdit && (
        <div className="sticky bottom-0 z-10 -mx-2 flex flex-wrap items-center gap-3 rounded-t-2xl border-t border-stone-200 bg-[#fffefc]/95 px-2 py-3">
          <Button variant="primary" label={SAVE} isLoading={busy} isDisabled={!dirty} onClick={() => void save()} />
          {dirty && (
            <Button
              variant="ghost"
              label="Undo my changes"
              onClick={() => {
                setDraft(null);
                setNotice(null);
              }}
            />
          )}
          {dirty && !notice && <span className="text-sm font-semibold text-[#8a5200]">Not saved yet</span>}
          {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
        </div>
      )}
    </Panel>
  );
}

function ColorField({ label, value, onChange, isDisabled, needsWhite }: { label: string; value: string; onChange: (v: string) => void; isDisabled: boolean; needsWhite?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="font-semibold text-ink-900">{label}</span>
      <span className="mt-1.5 flex items-center gap-2">
        <input type="color" value={value} disabled={isDisabled} onChange={(e) => onChange(e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border border-stone-300 bg-white p-1" />
        <span className="font-mono text-xs text-stone-600">{value}</span>
      </span>
      {needsWhite && whiteContrast(value) < 4.5 && <span className="mt-1 block text-xs font-semibold text-[#8a5200]">Too light: white words on it are hard to read. Pick a darker one.</span>}
    </label>
  );
}

function ThemeForm({ editor, t, tab, canEdit, onChange, onNotice }: { editor: Editor; t: FestivalTheme; tab: Tab; canEdit: boolean; onChange: (patch: Partial<FestivalTheme>) => void; onNotice: (n: MediaNotice) => void }) {
  const off = !canEdit;
  const decor = (p: Partial<FestivalTheme["decor"]>) => onChange({ decor: { ...t.decor, ...p } });
  const style = (p: Partial<FestivalTheme["style"]>) => onChange({ style: { ...t.style, ...p } });
  const banner = (p: Partial<FestivalTheme["banner"]>) => onChange({ banner: { ...t.banner, ...p } });
  const popup = (p: Partial<FestivalTheme["popup"]>) => onChange({ popup: { ...t.popup, ...p } });
  const mark = (p: Partial<FestivalTheme["watermark"]>) => onChange({ watermark: { ...t.watermark, ...p } });
  const slot = { canEdit, onNotice, builtIn: "", emptyLabel: "Empty", clearLabel: "Remove", saveLabel: SAVE };
  const where = (value: Where, set: (w: Where) => void) => (
    <div className="space-y-3">
      <Selector label="Where it shows" value={value} isDisabled={off} onChange={(v) => set(v as Where)} options={WHERE_OPTIONS} />
      {value === "chosen" && (
        <fieldset className="rounded-xl border border-stone-200 bg-white p-3">
          <legend className="px-1 text-sm font-semibold text-ink-900">Pages (shared by every part set to “Only the pages I choose”)</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {PAGE_KEYS.map((k) => (
              <label key={k} className="flex min-h-9 items-center gap-2 text-sm text-ink-900">
                <input type="checkbox" checked={t.pages.includes(k)} disabled={off} onChange={(e) => onChange({ pages: PAGE_KEYS.filter((x) => (x === k ? e.target.checked : t.pages.includes(x))) })} className="h-4.5 w-4.5 accent-forest-900" />
                {PAGE_LABELS[k]}
              </label>
            ))}
          </div>
          {t.pages.length === 0 && <p className="mt-1 text-xs font-semibold text-[#8a5200]">Tick at least one page, or it shows nowhere.</p>}
        </fieldset>
      )}
    </div>
  );
  const two = "grid gap-4 sm:grid-cols-2";
  const topbar = (p: Partial<FestivalTheme["topbar"]>) => onChange({ topbar: { ...t.topbar, ...p } });

  if (tab === "topbar") {
    const x = t.topbar;
    return (
      <div className="space-y-4">
        <Switch label="Festive film behind the logo and menu" description="It fills the whole top bar and scrolls to the left without an end." value={x.show} isDisabled={off} onChange={(show) => topbar({ show })} />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink-900">Pick a ready-made film</p>
          <FilmPicker wide value={x.strip} isDisabled={off} onPick={(strip) => topbar({ strip })} />
        </div>
        <StripMaker value={x} canEdit={canEdit} onNotice={onNotice} saveLabel={SAVE} onDone={(files) => topbar({ ...files, strip: "custom", show: true })} />
        {x.url && x.strip !== "custom" && <Button size="sm" label="Use my own film again" isDisabled={off} onClick={() => topbar({ strip: "custom" })} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <Selector
            label="Movement"
            value={x.speed}
            isDisabled={off}
            onChange={(v) => topbar({ speed: v as typeof x.speed })}
            options={[
              { value: "slow", label: "Slow" },
              { value: "normal", label: "Normal" },
              { value: "fast", label: "Fast" },
              { value: "still", label: "Still picture" },
            ]}
          />
          <NumberInput label="Darker (0 to 70 %)" value={x.dim} isDisabled={off} onChange={(v) => topbar({ dim: Math.max(0, Math.min(70, Math.round(Number(v) || 0))) })} />
          <NumberInput label="White behind the menu (60 to 100 %)" description="Keeps the logo and menu easy to read." value={x.plate} isDisabled={off} onChange={(v) => topbar({ plate: Math.max(60, Math.min(100, Math.round(Number(v) || 92))) })} />
        </div>
        <TextInput label="Festive words under the bar" description="For example “Happy Deepavali”. Empty = no line. Your own words: add the Kannada in Text & policies → Kannada." value={x.text} isDisabled={off} onChange={(text) => topbar({ text: text.slice(0, 120) })} />
        {x.text && (
          <>
            <div className={two}>
              <Selector
                label="Look of the words"
                value={x.textStyle}
                isDisabled={off}
                onChange={(v) => topbar({ textStyle: v as typeof x.textStyle })}
                options={[
                  { value: "gold", label: "Shining gold" },
                  { value: "glow", label: "Glowing" },
                  { value: "festive", label: "Shine colour with depth" },
                  { value: "white", label: "White" },
                  { value: "plain", label: "White, simple letters" },
                ]}
              />
              <Selector
                label="Size"
                value={x.textSize}
                isDisabled={off}
                onChange={(v) => topbar({ textSize: v as typeof x.textSize })}
                options={[
                  { value: "small", label: "Small" },
                  { value: "medium", label: "Medium" },
                  { value: "large", label: "Large" },
                ]}
              />
            </div>
            <Switch label="Words scroll to the left" description="Off = the words stay in the middle." value={x.textMoves} isDisabled={off} onChange={(textMoves) => topbar({ textMoves })} />
            <LinkField editor={editor} label="The words open (optional)" value={x.textUrl} isDisabled={off} onChange={(textUrl) => topbar({ textUrl })} />
          </>
        )}
        <Switch label="Show on phones" value={x.phones} isDisabled={off} onChange={(phones) => topbar({ phones })} />
        {where(x.where, (w) => topbar({ where: w }))}
        <p className="text-xs text-stone-600">The film loads after the page, so pages stay fast. Visitors who save data or switched off motion see the still picture. It never shows on My booking and My Trips.</p>
      </div>
    );
  }

  if (tab === "basics") {
    return (
      <div className="space-y-4">
        <TextInput label="Theme name" description="Also written in the enquiries that come from its pop-up." value={t.name} isDisabled={off} onChange={(name) => onChange({ name })} />
        <div className={two}>
          <DateTimeField label="Starts" description="Empty = as soon as it is switched on." value={t.startsAt ?? ""} isDisabled={off} onChange={(v) => onChange({ startsAt: v || null })} />
          <DateTimeField label="Ends" description="Empty = until you switch it off." value={t.endsAt ?? ""} isDisabled={off} onChange={(v) => onChange({ endsAt: v || null })} />
        </div>
        {t.startsAt && t.endsAt && Date.parse(t.endsAt) <= Date.parse(t.startsAt) && <Notice kind="error">The end must be after the start.</Notice>}
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField label="Main colour" value={t.colors.from} needsWhite isDisabled={off} onChange={(from) => onChange({ colors: { ...t.colors, from } })} />
          <ColorField label="Second colour" value={t.colors.to} needsWhite isDisabled={off} onChange={(to) => onChange({ colors: { ...t.colors, to } })} />
          <ColorField label="Shine colour" value={t.colors.accent} isDisabled={off} onChange={(accent) => onChange({ colors: { ...t.colors, accent } })} />
        </div>
        <Selector
          label="Festival drawing"
          description="Shown in the pop-up and banner, on card corners, and as the watermark."
          value={t.emblem}
          isDisabled={off}
          onChange={(v) => onChange({ emblem: v as FestivalTheme["emblem"] })}
          options={[
            { value: "tree", label: "Christmas tree" },
            { value: "snowflake", label: "Snowflake" },
            { value: "star", label: "Star" },
            { value: "diya", label: "Diya" },
            { value: "kite", label: "Kite" },
            { value: "marigold", label: "Marigold" },
            { value: "splash", label: "Colour splash" },
            { value: "flag", label: "Pennant in the theme's colours" },
            { value: "lotus", label: "Lotus" },
            { value: "custom", label: "My own picture" },
            { value: "none", label: "None" },
          ]}
        />
        {t.emblem === "custom" && <MediaSlot {...slot} kind="image" label="My festival drawing" hint="Best: a square PNG with a see-through background." value={t.emblemUrl} emptyNote="Upload a picture." onChange={(emblemUrl) => onChange({ emblemUrl })} />}
      </div>
    );
  }

  if (tab === "decor") {
    const d = t.decor;
    return (
      <div className="space-y-4">
        <div className={two}>
          <Selector
            label="Hanging under the menu"
            value={d.garland}
            isDisabled={off}
            onChange={(v) => decor({ garland: v as typeof d.garland })}
            options={[
              { value: "none", label: "Nothing" },
              { value: "lights", label: "Glowing lights" },
              { value: "marigold", label: "Marigold toran" },
              { value: "diyas", label: "Hanging diyas" },
              { value: "bunting", label: "Flags in the theme's colours" },
              { value: "lanterns", label: "Lanterns" },
              { value: "custom", label: "My own picture" },
            ]}
          />
          <Selector
            label="Falling over the page"
            value={d.falling}
            isDisabled={off}
            onChange={(v) => decor({ falling: v as typeof d.falling })}
            options={[
              { value: "none", label: "Nothing" },
              { value: "snow", label: "Snow" },
              { value: "sparkles", label: "Sparkles" },
              { value: "petals", label: "Flower petals" },
              { value: "confetti", label: "Confetti" },
              { value: "colours", label: "Holi colours" },
              { value: "kites", label: "Kites" },
              { value: "leaves", label: "Mango leaves" },
              { value: "stars", label: "Stars" },
              { value: "custom", label: "My own picture" },
            ]}
          />
        </div>
        {(d.garland === "custom" || d.falling === "custom") && (
          <div className={two}>
            {d.garland === "custom" && <MediaSlot {...slot} kind="image" label="My hanging picture" hint="Repeated side by side, 56 px high. Best: a wide PNG with a see-through background." value={d.garlandUrl} emptyNote="Upload a picture." onChange={(garlandUrl) => decor({ garlandUrl })} />}
            {d.falling === "custom" && <MediaSlot {...slot} kind="image" label="My falling picture" hint="Small PNG with a see-through background, about 100 × 100." value={d.fallingUrl} emptyNote="Upload a picture." onChange={(fallingUrl) => decor({ fallingUrl })} />}
          </div>
        )}
        {d.falling !== "none" && (
          <div className={two}>
            <Selector label="How many pieces" description="Phones always get half. “Light” is the fastest." value={d.amount} isDisabled={off} onChange={(v) => decor({ amount: v as typeof d.amount })} options={AMOUNTS.map((a) => ({ value: a, label: a === "light" ? "Light" : a === "medium" ? "Medium" : "Full" }))} />
            <NumberInput label="Stop falling after (seconds)" description="0 = keeps falling." value={d.seconds} isDisabled={off} onChange={(v) => decor({ seconds: Math.max(0, Math.min(600, Math.round(Number(v) || 0))) })} />
          </div>
        )}
        <Switch label="Show decorations on phones" value={d.phones} isDisabled={off} onChange={(phones) => decor({ phones })} />
        {where(d.where, (w) => decor({ where: w }))}
        <p className="text-xs text-stone-600">Decorations never show on My booking and My Trips, so nothing distracts from paying. Visitors who switched off motion or save data don&apos;t get falling pieces.</p>
      </div>
    );
  }

  if (tab === "style") {
    const x = t.style;
    return (
      <div className="space-y-4">
        <div className={two}>
          <Selector
            label="Trip cards and info cards"
            value={x.cards}
            isDisabled={off}
            onChange={(v) => style({ cards: v as typeof x.cards })}
            options={[
              { value: "none", label: "As usual" },
              { value: "ribbon", label: "Real festival picture as a ribbon" },
              { value: "royal", label: "Double gold frame" },
              { value: "corner", label: "Festival drawing in the corner" },
              { value: "edge", label: "Striped festive edge" },
              { value: "glow", label: "Glowing border" },
            ]}
          />
          <Selector
            label="Headings"
            value={x.headings}
            isDisabled={off}
            onChange={(v) => style({ headings: v as typeof x.headings })}
            options={[
              { value: "none", label: "As usual" },
              { value: "underline", label: "Coloured underline" },
              { value: "wavy", label: "Wavy underline" },
              { value: "gradient", label: "Theme colours in the letters" },
            ]}
          />
        </div>
        <div className={two}>
          <Selector
            label="Titles and prices on cards"
            value={x.cardText}
            isDisabled={off}
            onChange={(v) => style({ cardText: v as typeof x.cardText })}
            options={[
              { value: "none", label: "As usual" },
              { value: "theme", label: "The theme's main colour" },
              { value: "gradient", label: "Both theme colours" },
              { value: "gold", label: "Dark gold" },
            ]}
          />
          <Selector
            label="How cards move"
            description="When pointed at with a mouse. On phones a card presses in when tapped."
            value={x.cardMotion}
            isDisabled={off}
            onChange={(v) => style({ cardMotion: v as typeof x.cardMotion })}
            options={[
              { value: "none", label: "As usual" },
              { value: "rise", label: "Rise up" },
              { value: "tilt", label: "3D tilt" },
              { value: "shine", label: "Light runs over the card" },
            ]}
          />
          <Selector
            label="Pattern behind the pages"
            value={x.pattern}
            isDisabled={off}
            onChange={(v) => style({ pattern: v as typeof x.pattern })}
            options={[
              { value: "none", label: "None" },
              { value: "rangoli", label: "Rangoli" },
              { value: "stars", label: "Stars" },
              { value: "diamonds", label: "Diamonds" },
              { value: "paisley", label: "Paisley (mango)" },
              { value: "waves", label: "Waves" },
              { value: "flowers", label: "Flowers" },
            ]}
          />
          {x.pattern !== "none" && <NumberInput label="Pattern strength (3 to 30 %)" description="10 or less keeps words easy to read." value={x.patternStrength} isDisabled={off} onChange={(v) => style({ patternStrength: Math.max(3, Math.min(30, Math.round(Number(v) || 10))) })} />}
        </div>
        <Switch label="Festive line under the menu" value={x.headerLine} isDisabled={off} onChange={(headerLine) => style({ headerLine })} />
        <Switch label="Festive line above the footer" value={x.footerLine} isDisabled={off} onChange={(footerLine) => style({ footerLine })} />
        <Switch label="Soft festive colour behind the pages" value={x.pageTint} isDisabled={off} onChange={(pageTint) => style({ pageTint })} />
        <Switch label="Book buttons in the theme's colours" description="Off keeps the orange Book button visitors already know." value={x.buttons} isDisabled={off} onChange={(buttons) => style({ buttons })} />
        {where(x.where, (w) => style({ where: w }))}
      </div>
    );
  }

  if (tab === "banner") {
    const b = t.banner;
    return (
      <div className="space-y-4">
        <Switch label="Show the banner" description="On the home page it sits under the first screen; on other pages, above the footer." value={b.show} isDisabled={off} onChange={(show) => banner({ show })} />
        <MediaBoxes what="Banner" media={b.media} canEdit={canEdit} onNotice={onNotice} onChange={(m) => banner({ media: m })} />
        <Selector
          label="Layout"
          value={b.layout}
          isDisabled={off}
          onChange={(v) => banner({ layout: v as typeof b.layout })}
          options={[
            { value: "beside", label: "Words beside the picture" },
            { value: "cover", label: "Words over the picture" },
            { value: "poster", label: "Only my picture, shown whole (a finished design)" },
          ]}
        />
        <div className={two}>
          <TextInput label="Small tag" value={b.badge} isDisabled={off} onChange={(badge) => banner({ badge })} />
          <TextInput label="Heading" value={b.title} isDisabled={off} onChange={(title) => banner({ title })} />
        </div>
        <TextArea label="Text" rows={3} value={b.text} isDisabled={off} onChange={(text) => banner({ text })} />
        <div className={two}>
          <TextInput label="Button" description="Empty = no button." value={b.buttonLabel} isDisabled={off} onChange={(buttonLabel) => banner({ buttonLabel })} />
          <LinkField editor={editor} label="The banner and its button open" value={b.buttonUrl} isDisabled={off} onChange={(buttonUrl) => banner({ buttonUrl })} />
        </div>
        {where(b.where, (w) => banner({ where: w }))}
      </div>
    );
  }

  if (tab === "popup") {
    const p = t.popup;
    return (
      <div className="space-y-4">
        <Switch label="Show the pop-up" value={p.show} isDisabled={off} onChange={(show) => popup({ show })} />
        <div className={two}>
          <TextInput label="Small tag" value={p.badge} isDisabled={off} onChange={(badge) => popup({ badge })} />
          <TextInput label="Heading" value={p.title} isDisabled={off} onChange={(title) => popup({ title })} />
        </div>
        <TextArea label="Text" rows={3} value={p.text} isDisabled={off} onChange={(text) => popup({ text })} />
        <MediaBoxes what="Pop-up" media={p.media} canEdit={canEdit} onNotice={onNotice} onChange={(m) => popup({ media: m })} />
        <Switch label="Ask for name and mobile number" description="Requests arrive in Enquiries with the theme's name. Off = the pop-up only has a button." value={p.form} isDisabled={off} onChange={(form) => popup({ form })} />
        {p.form ? (
          <>
            <div className={two}>
              <TextInput label="Question above the choices" value={p.chipsLabel} isDisabled={off} onChange={(chipsLabel) => popup({ chipsLabel })} />
              <LinesField label="Choices" description={`One per line, up to ${MAX_CHIPS}. Empty = no choices.`} items={p.chips} isDisabled={off} onChange={(chips) => popup({ chips: [...new Set(chips)] })} />
            </div>
            <div className={two}>
              <Switch label="Also ask how many people" value={p.askPeople} isDisabled={off} onChange={(askPeople) => popup({ askPeople })} />
              <Switch label="Also ask which dates" value={p.askDates} isDisabled={off} onChange={(askDates) => popup({ askDates })} />
            </div>
            <div className={two}>
              <TextInput label="Thank-you heading" value={p.thanksTitle} isDisabled={off} onChange={(thanksTitle) => popup({ thanksTitle })} />
              <TextInput label="Thank-you text" value={p.thanksText} isDisabled={off} onChange={(thanksText) => popup({ thanksText })} />
            </div>
          </>
        ) : (
          <LinkField editor={editor} label="Button opens" description="A trip’s dates and seats, or any page." value={p.buttonUrl} isDisabled={off} onChange={(buttonUrl) => popup({ buttonUrl })} />
        )}
        <div className={two}>
          <TextInput label="Button" value={p.buttonLabel} isDisabled={off} onChange={(buttonLabel) => popup({ buttonLabel })} />
          <TextInput label="Close button" value={p.laterLabel} isDisabled={off} onChange={(laterLabel) => popup({ laterLabel })} />
        </div>
        <Switch label="WhatsApp link" value={p.whatsapp} isDisabled={off} onChange={(whatsapp) => popup({ whatsapp })} />
        {p.whatsapp && (
          <div className={two}>
            <TextInput label="WhatsApp words" value={p.whatsappLabel} isDisabled={off} onChange={(whatsappLabel) => popup({ whatsappLabel })} />
            <TextInput label="Message it starts with" value={p.whatsappMessage} isDisabled={off} onChange={(whatsappMessage) => popup({ whatsappMessage })} />
          </div>
        )}
        <div className={two}>
          <TextInput label="Extra link" description="Empty = no link." value={p.linkLabel} isDisabled={off} onChange={(linkLabel) => popup({ linkLabel })} />
          <TextInput label="Extra link opens" value={p.linkUrl} isDisabled={off} onChange={(linkUrl) => popup({ linkUrl })} />
        </div>
        <div className={two}>
          <NumberInput label="Opens after (seconds)" value={p.delaySeconds} isDisabled={off} onChange={(v) => popup({ delaySeconds: Math.max(1, Math.min(120, Math.round(Number(v) || 5))) })} />
          <Selector
            label="Shows again"
            description="Never again to someone who sent the form."
            value={p.repeat}
            isDisabled={off}
            onChange={(v) => popup({ repeat: v as typeof p.repeat })}
            options={[
              { value: "visit", label: "On every new visit" },
              { value: "day", label: "Once a day" },
              { value: "three_days", label: "Once in 3 days" },
              { value: "week", label: "Once a week" },
              { value: "once", label: "Only once" },
            ]}
          />
        </div>
        {where(p.where, (w) => popup({ where: w }))}
        <p className="text-xs text-stone-600">Only one pop-up opens on a page: while this one is on, the offer pop-up waits for a page where this one does not show.</p>
      </div>
    );
  }

  const w = t.watermark;
  return (
    <div className="space-y-4">
      <Switch label="Show the watermark" description="A faint picture over the page. It never blocks a tap." value={w.show} isDisabled={off} onChange={(show) => mark({ show })} />
      <MediaSlot {...slot} kind="image" label="My watermark (picture or GIF)" hint="Best: a PNG with a see-through background." value={w.url} emptyNote="Empty = the festival drawing from “Dates & colours”." onChange={(url) => mark({ url })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Selector
          label="Place"
          value={w.place}
          isDisabled={off}
          onChange={(v) => mark({ place: v as typeof w.place })}
          options={[
            { value: "bottom-left", label: "Bottom left" },
            { value: "bottom-right", label: "Bottom right" },
            { value: "top-left", label: "Top left" },
            { value: "top-right", label: "Top right" },
            { value: "center", label: "Middle" },
            { value: "tile", label: "Repeated everywhere" },
          ]}
        />
        <NumberInput label="Strength (2 to 30 %)" description="8 or less keeps words easy to read." value={w.opacity} isDisabled={off} onChange={(v) => mark({ opacity: Math.max(2, Math.min(30, Math.round(Number(v) || 8))) })} />
        <NumberInput label="Size (10 to 90 %)" value={w.size} isDisabled={off} onChange={(v) => mark({ size: Math.max(10, Math.min(90, Math.round(Number(v) || 40))) })} />
      </div>
      <Switch label="Show on phones" value={w.phones} isDisabled={off} onChange={(phones) => mark({ phones })} />
      {where(w.where, (x) => mark({ where: x }))}
    </div>
  );
}

/** The real website components, drawn with the unsaved theme. */
function Preview({ t, tab, phone, setPhone }: { t: FestivalTheme; tab: Tab; phone: boolean; setPhone: (v: boolean) => void }) {
  const b = t.banner;
  const showPopup = tab === "popup";
  const showBanner = tab === "banner";
  return (
    <aside aria-label="Preview" className="min-w-0 space-y-2 xl:sticky xl:top-4 xl:self-start">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink-900">Preview</p>
        <div className="flex gap-1">
          {(
            [
              [false, "Wide", Monitor],
              [true, "Phone", Smartphone],
            ] as const
          ).map(([v, label, Icon]) => (
            <button key={label} type="button" aria-pressed={phone === v} onClick={() => setPhone(v)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${phone === v ? "bg-forest-900 text-white" : "border border-stone-300 bg-white text-forest-900"}`}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className={`relative overflow-hidden rounded-2xl border border-stone-300 bg-[#fffefc] ${phone ? "mx-auto max-w-[375px]" : ""}`} style={festivalVars(t)} data-testid="festival-preview">
        {showPopup ? (
          t.popup.title ? (
            <FestivalPopupCard key={t.id} theme={t} whatsappUrl="https://wa.me/" onClose={() => undefined} titleId="festival-preview-title" preview />
          ) : (
            <p className="p-6 text-sm text-stone-600">Write a heading to see the pop-up.</p>
          )
        ) : (
          <div className="relative min-h-[22rem]">
            <div className="relative isolate border-b-4" style={{ borderColor: t.style.headerLine ? t.colors.accent : "transparent", ...plate(t) }}>
              {t.topbar.show && <FestivalStripView key={phone ? "phone" : "wide"} theme={t} preview={phone ? "phone" : "wide"} />}
              <div className="flex h-16 items-center justify-between px-4">
                <span className="fest-plate font-display text-base font-semibold text-forest-900">Sanchari Trips</span>
                <span className="fest-plate text-xs text-stone-600">Menu</span>
              </div>
            </div>
            {t.topbar.show && <FestivalLineView theme={t} preview={phone ? "phone" : "wide"} />}
            <div className="relative h-0">
              <FestivalGarland theme={t} />
            </div>
            <div className="relative isolate space-y-4 px-4 pt-16 pb-6" style={t.style.pageTint ? { background: `linear-gradient(180deg, ${t.colors.from}17, ${t.colors.accent}1f, ${t.colors.to}17)` } : undefined}>
              <div className="absolute inset-0 -z-10">
                <FestivalPattern theme={t} preview />
              </div>
              {(showBanner || b.show) && (b.title || b.media.url) && <FestivalBannerCard theme={t} phone />}
              {!showBanner && <SampleCard t={t} />}
            </div>
            <FestivalFalling key={`${t.decor.falling}${t.decor.amount}`} theme={t} preview />
            {(t.watermark.show || tab === "watermark") && <FestivalWatermark theme={t} preview />}
          </div>
        )}
      </div>
      <p className="text-xs text-stone-600">Shows your changes before you save. Forms and links here do nothing.</p>
    </aside>
  );
}

/** Real card and heading classes: the switches here are the same ones the website sets on its pages. */
function SampleCard({ t }: { t: FestivalTheme }) {
  const x = t.style;
  const on = (v: string) => (v === "none" ? undefined : v);
  return (
    <div data-fest-cards={on(x.cards)} data-fest-text={on(x.cardText)} data-fest-motion={on(x.cardMotion)} data-fest-headings={on(x.headings)} data-fest-buttons={x.buttons || undefined}>
      <div className="fest-sample space-y-3">
        <h2 className="font-display text-2xl font-semibold text-forest-900">A section heading</h2>
        <div className="card-theme theme-coorg card-tap p-4 pt-8">
          <h3 className="th-text font-display text-lg font-semibold">A trip card</h3>
          <p className="mt-1 text-sm text-stone-600">Dates and a short line.</p>
          <p className="card-price mt-2 font-display text-lg font-semibold text-forest-900">₹4,999</p>
          <span className="btn-sunset mt-3 inline-flex min-h-10 px-4 text-sm">View itinerary &amp; book</span>
        </div>
        <div className="tile tile-lagoon p-4 pt-5">
          <h3 className="font-display text-base font-semibold">An info card</h3>
          <p className="mt-1 text-sm text-stone-600">A short fact about the trip.</p>
        </div>
      </div>
    </div>
  );
}
