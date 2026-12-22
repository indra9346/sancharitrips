"use client";

import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Copy, MapPin, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { MediaNotice } from "@/components/admin/SiteMediaManager";
import { Notice, Panel, useAdminContent } from "@/components/admin/kit";
import { CardSection } from "@/components/CardSection";
import { HangTag } from "@/components/HangTag";
import {
  CARD_COMBOS,
  CARD_DESIGNS,
  CARD_DESIGN_LABELS,
  CARD_PATTERNS,
  CARD_PATTERN_LABELS,
  CARD_SETS,
  CARD_TYPES,
  CARD_TYPE_LABELS,
  MAX_MIX,
  MAX_OWN_COMBOS,
  CARD_SIZES,
  LAYOUT_FORMATS,
  LAYOUT_FORMAT_LABELS,
  LAYOUT_SECTIONS,
  LAYOUT_SETS,
  LAYOUT_SECTION_KEYS,
  PHOTO_FOCUS,
  PHOTO_SHAPE_LABELS,
  PAUSE_CHOICES,
  cardLooksCss,
  mergeCardLooks,
  rowTiming,
  type CardLayout,
  type LayoutSection,
  type CardCombo,
  type CardLook,
  type CardLooks,
  type CardType,
} from "@/lib/card-looks";

type Editor = ReturnType<typeof useAdminContent>;
const SAVE = "Save card designs";
const opts = <T extends string>(o: Record<T, string>) => (Object.entries(o) as [T, string][]).map(([value, label]) => ({ value, label }));

export function CardLooksManager({ editor, canEdit }: { editor: Editor; canEdit: boolean }) {
  const { content } = editor;
  const saved = useMemo(() => (content ? mergeCardLooks((content.settings as { cardLooks?: unknown }).cardLooks) : null), [content]);
  const [draft, setDraft] = useState<CardLooks | null>(null);
  const [type, setType] = useState<CardType>("trip");
  const [part, setPart] = useState<"looks" | "layouts" | "banners">("looks");
  const [section, setSection] = useState<LayoutSection>("homeTrips");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MediaNotice>(null);
  const dirty = draft !== null;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!saved) return <p className="text-sm text-stone-600">Loading…</p>;
  const s = draft ?? saved;
  const x = s.types[type];
  const off = !canEdit || !s.enabled;
  const change = (patch: Partial<CardLooks>) => {
    setNotice(null);
    setDraft({ ...s, ...patch });
  };
  const edit = (patch: Partial<CardLook>) => change({ types: { ...s.types, [type]: { ...x, ...patch } } });
  const combos = [...CARD_COMBOS, ...s.own];

  function toggle(id: string) {
    if (x.mode === "same") return edit({ one: id });
    const has = x.colours.includes(id);
    if (has && x.colours.length === 1) return setNotice({ kind: "error", text: "Keep at least one colour pair." });
    edit({ colours: has ? x.colours.filter((c) => c !== id) : [...x.colours, id].slice(0, MAX_MIX) });
  }
  function addOwn() {
    let n = 1;
    while (s.own.some((c) => c.id === `own-${n}`)) n++;
    const c: CardCombo = { id: `own-${n}`, name: `My colours ${n}`, a: "#0f8fa3", b: "#f5a524", pattern: "dots" };
    change({ own: [...s.own, c], types: { ...s.types, [type]: x.mode === "same" ? { ...x, one: c.id } : { ...x, colours: [...x.colours, c.id].slice(-MAX_MIX) } } });
  }
  function removeOwn(id: string) {
    const types = Object.fromEntries(
      CARD_TYPES.map((t) => {
        const l = s.types[t];
        const colours = l.colours.filter((c) => c !== id);
        return [t, { ...l, colours: colours.length ? colours : ["lagoon"], one: l.one === id ? "lagoon" : l.one }];
      })
    ) as CardLooks["types"];
    change({ own: s.own.filter((c) => c.id !== id), types });
  }
  const setOwn = (id: string, patch: Partial<CardCombo>) => change({ own: s.own.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  async function save() {
    setBusy(true);
    setNotice(null);
    const r = await editor.save("settings.save", { key: "card_looks", value: s });
    setBusy(false);
    if (r.ok) {
      setDraft(null);
      setNotice({ kind: "ok", text: "Saved. The website shows it within a minute." });
    } else setNotice({ kind: "error", text: r.error });
  }

  return (
    <Panel title="Card designs" description="Colours, patterns, shapes and movement for every kind of card on the website, all year round. Cards beside each other can all look different, or you can make them all the same. Nothing changes on the website until you press Save.">
      <Switch label="Card designs on the website" description="Off brings back the plain cards. Your choices stay saved." value={s.enabled} isDisabled={!canEdit} onChange={(enabled) => change({ enabled })} />

      <fieldset disabled={off} className="space-y-2 disabled:opacity-60">
        <legend className="text-sm font-semibold text-ink-900">Set all cards in one tap</legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(CARD_SETS).map(([key, set]) => (
            <button key={key} type="button" onClick={() => change({ types: set.make() })} className="min-h-14 rounded-xl border border-stone-300 bg-white p-3 text-left hover:border-forest-900">
              <span className="block text-sm font-semibold text-ink-900">{set.name}</span>
              <span className="block text-xs text-stone-600">{set.note}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Selector label="Pattern strength" value={s.strength} isDisabled={off} onChange={(v) => change({ strength: v as CardLooks["strength"] })} options={opts({ light: "Light", medium: "Medium", strong: "Strong" })} />
        <Selector
          label="While a festival theme is on"
          value={s.festival}
          isDisabled={off}
          onChange={(v) => change({ festival: v as CardLooks["festival"] })}
          options={opts({ keep: "Cards keep these colours, the festival adds its ribbon", theme: "Card text and movement follow the festival" })}
        />
      </div>

      <div role="group" aria-label="What to set" className="flex flex-wrap gap-2 rounded-2xl bg-stone-100 p-1.5">
        {(
          [
            ["looks", "Colours, designs and movement"],
            ["layouts", "Layouts and sizes of each section"],
            ["banners", "Banners and posters"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)} className={`min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold ${part === k ? "bg-white text-forest-900 shadow" : "text-stone-600 hover:text-forest-900"}`}>
            {label}
          </button>
        ))}
      </div>

      {part === "layouts" && <LayoutsPart s={s} section={section} setSection={setSection} off={off} change={change} />}
      {part === "banners" && <BannersPart s={s} off={off} change={change} />}

      {part === "looks" && (
      <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Switch
          label="Hanging name tags on trip cards"
          description="A kraft paper tag with the place name hangs by a thread from a gold eyelet under the photo."
          value={s.tags.show}
          isDisabled={off}
          onChange={(show) => change({ tags: { ...s.tags, show } })}
        />
        <Switch label="Tags sway gently" value={s.tags.swing} isDisabled={off || !s.tags.show} onChange={(swing) => change({ tags: { ...s.tags, swing } })} />
        <Selector
          label="How page sections come in while scrolling"
          value={s.motion.sections}
          isDisabled={!canEdit}
          onChange={(v) => change({ motion: { ...s.motion, sections: v as CardLooks["motion"]["sections"] } })}
          options={opts({ mixed: "Each section in its own way (rise, slide, zoom)", rise: "All rise up softly", slide: "All slide in from the sides", zoom: "All zoom in softly", off: "No movement" })}
        />
        <Switch label="Smooth change between pages" description="The old page fades out and the new one rises in (0.4 s)." value={s.motion.pages} isDisabled={!canEdit} onChange={(pages) => change({ motion: { ...s.motion, pages } })} />
        <Switch label="Loading bar at the top" description="A slim bar runs across the top while the next page loads." value={s.motion.loadingBar} isDisabled={!canEdit} onChange={(loadingBar) => change({ motion: { ...s.motion, loadingBar } })} />
        <Switch
          label="Trip rows move by themselves"
          description="The rows slide one card at a time, smoothly, with a short pause. They wait while a visitor touches or points at them."
          value={s.rows.auto}
          isDisabled={off}
          onChange={(auto) => change({ rows: { ...s.rows, auto } })}
        />
        <Selector
          label="Each card stays for"
          value={String(s.rows.pause)}
          isDisabled={off || !s.rows.auto}
          onChange={(v) => change({ rows: { ...s.rows, pause: Number(v) } })}
          options={PAUSE_CHOICES.map((n) => ({ value: String(n), label: `${n} seconds, then the next card slides in` }))}
        />
        <Selector
          label="The slide itself"
          value={s.rows.glide}
          isDisabled={off || !s.rows.auto}
          onChange={(v) => change({ rows: { ...s.rows, glide: v as CardLooks["rows"]["glide"] } })}
          options={opts({ quick: "Quick (0.45 s)", smooth: "Smooth (0.7 s)", gentle: "Gentle (1 s)" })}
        />
      </div>

      <div role="group" aria-label="Kind of card" className="flex flex-wrap gap-2 border-t border-stone-200 pt-5">
        {CARD_TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={t === type} onClick={() => setType(t)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${t === type ? "bg-forest-900 text-white" : "border border-stone-300 bg-white text-forest-900 hover:border-forest-900"}`}>
            {CARD_TYPE_LABELS[t].name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <p className="text-sm text-stone-600">Shown on: {CARD_TYPE_LABELS[type].where}.</p>
          <Selector
            label="Colours"
            value={x.mode}
            isDisabled={off}
            onChange={(v) => edit({ mode: v as CardLook["mode"] })}
            options={opts({ mix: "Different on each card", same: "The same on all these cards", old: "Keep the plain look for this kind" })}
          />
          {x.mode !== "old" && (
            <>
              <fieldset disabled={off}>
                <legend className="text-sm font-semibold text-ink-900">{x.mode === "mix" ? "Colour pairs that take turns" : "Colour pair for all of them"}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {combos.map((c) => {
                    const on = x.mode === "same" ? x.one === c.id : x.colours.includes(c.id);
                    return (
                      <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle(c.id)} className={`flex min-h-12 items-center gap-2 rounded-xl border-2 bg-white p-2 text-left text-xs font-semibold text-ink-900 ${on ? "border-forest-900" : "border-stone-200 opacity-70 hover:opacity-100"}`}>
                        <span aria-hidden="true" className="h-8 w-8 shrink-0 rounded-lg" style={{ background: `linear-gradient(135deg, ${c.a} 50%, ${c.b} 50%)` }} />
                        <span className="min-w-0">{c.name || "My colours"}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              {s.own.map((c) => (
                <div key={c.id} className="space-y-3 rounded-2xl border border-stone-200 bg-[#f7fbf9] p-4">
                  <TextInput label="Name of your colour pair" value={c.name} isDisabled={off} onChange={(name) => setOwn(c.id, { name: name.slice(0, 40) })} />
                  <div className="flex flex-wrap items-end gap-4">
                    {(["a", "b"] as const).map((k) => (
                      <label key={k} className="text-xs font-semibold text-ink-900">
                        {k === "a" ? "Main colour" : "Second colour"}
                        <input type="color" value={c[k]} disabled={off} onChange={(e) => setOwn(c.id, { [k]: e.target.value })} className="mt-1 block h-11 w-16 cursor-pointer rounded-lg border border-stone-300 bg-white p-1" />
                      </label>
                    ))}
                    <Selector label="Its pattern" value={c.pattern} isDisabled={off} onChange={(v) => setOwn(c.id, { pattern: v as CardCombo["pattern"] })} options={CARD_PATTERNS.map((value) => ({ value, label: CARD_PATTERN_LABELS[value] }))} />
                    <Button variant="secondary" label="Remove" icon={<Trash2 className="h-4 w-4" />} isDisabled={off} onClick={() => removeOwn(c.id)} />
                  </div>
                </div>
              ))}
              {s.own.length < MAX_OWN_COMBOS && <Button variant="secondary" label="Add my own colour pair" icon={<Plus className="h-4 w-4" />} isDisabled={off} onClick={addOwn} />}
              <p className="text-xs text-stone-600">Titles and prices are darkened by themselves when a colour is too light to read.</p>

              <div className="grid gap-4 sm:grid-cols-2">
                <Selector label="Design" value={x.design} isDisabled={off} onChange={(v) => edit({ design: v as CardLook["design"] })} options={(["mix", ...CARD_DESIGNS] as const).map((value) => ({ value, label: CARD_DESIGN_LABELS[value] }))} />
                <Selector label="Pattern" value={x.pattern} isDisabled={off} onChange={(v) => edit({ pattern: v as CardLook["pattern"] })} options={(["own", "none", ...CARD_PATTERNS] as const).map((value) => ({ value, label: CARD_PATTERN_LABELS[value] }))} />
                <Selector label="Titles and prices" value={x.words} isDisabled={off} onChange={(v) => edit({ words: v as CardLook["words"] })} options={opts({ own: "In the card's colour", gradient: "Two colours blended", dark: "Dark, plain" })} />
                <Selector label="When the mouse is on it" value={x.hover} isDisabled={off} onChange={(v) => edit({ hover: v as CardLook["hover"] })} options={opts({ none: "Stays still", rise: "Rises", tilt: "Tilts in 3D", shine: "A light passes over", glow: "Glows" })} />
                <Selector label="When it comes on screen (computers only)" value={x.enter} isDisabled={off} onChange={(v) => edit({ enter: v as CardLook["enter"] })} options={opts({ none: "Just shows", rise: "Slides up", zoom: "Grows", turn: "Turns up in 3D" })} />
              </div>
            </>
          )}
          <Button
            variant="secondary"
            label={`Use this for all kinds of cards`}
            icon={<Copy className="h-4 w-4" />}
            isDisabled={off}
            onClick={() => change({ types: Object.fromEntries(CARD_TYPES.map((t) => [t, { ...x, colours: [...x.colours] }])) as CardLooks["types"] })}
          />
        </div>

        <aside aria-label="Preview" className="min-w-0 space-y-2 xl:sticky xl:top-4 xl:self-start">
          <p className="text-sm font-semibold text-ink-900">Preview</p>
          <style>{cardLooksCss(s, ".card-sample")}</style>
          <div data-testid="card-preview" className="card-sample grid grid-cols-1 gap-5 rounded-2xl border border-stone-300 bg-[#fffefc] p-5 sm:grid-cols-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <SampleCard key={`${type}-${i}`} type={type} i={i} />
            ))}
          </div>
          <p className="text-xs text-stone-600">Shows your changes before you save. The sample words are only for this preview.</p>
        </aside>
      </div>

      </>
      )}

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" label={busy ? "Saving…" : SAVE} isDisabled={!canEdit || !dirty || busy} onClick={() => void save()} />
        {dirty && (
          <Button
            variant="secondary"
            label="Undo changes"
            isDisabled={busy}
            onClick={() => {
              setDraft(null);
              setNotice(null);
            }}
          />
        )}
      </div>
    </Panel>
  );
}

const PLACES = ["Coorg", "Gokarna", "Chikmagalur", "Hampi", "Udupi", "Agumbe"];
function SampleCard({ type, i }: { type: CardType; i: number }) {
  const themed = type === "trip" || type === "date" || type === "category" || type === "story" || type === "day";
  const photo = type === "trip" || type === "category" || type === "story";
  return (
    <div data-card={type} className={`${themed ? "card-theme" : "tile tile-lagoon"} ${photo ? "" : "p-4 pt-5"}`}>
      {photo && <div aria-hidden="true" className="aspect-[16/9] bg-gradient-to-br from-stone-300 to-stone-500" />}
      <div className={photo ? "p-4" : ""}>
        {type === "trip" && <HangTag text={PLACES[i]} />}
        {!photo && (
          <span className="tile-num mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/85 shadow-sm">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
        <h3 className="font-display text-lg font-semibold">{PLACES[i]} sample card</h3>
        <p className="mt-1 text-sm text-stone-600">A short line about this card.</p>
        {(type === "trip" || type === "date") && <p className="card-price mt-2 font-display text-lg font-semibold">₹4,999</p>}
        {type === "trip" && <span className="btn-sunset mt-3 inline-flex min-h-10 px-4 text-sm">View itinerary</span>}
      </div>
    </div>
  );
}

type Change = (patch: Partial<CardLooks>) => void;

function LayoutsPart({ s, section, setSection, off, change }: { s: CardLooks; section: LayoutSection; setSection: (k: LayoutSection) => void; off: boolean; change: Change }) {
  const l = s.layouts[section];
  const edit = (patch: Partial<CardLayout>) => change({ layouts: { ...s.layouts, [section]: { ...l, ...patch } } });
  const sample = section === "homeDates" ? "date" : section === "homeKinds" ? "category" : "trip";
  return (
    <div className="space-y-5">
      <fieldset disabled={off} className="space-y-2 disabled:opacity-60">
        <legend className="text-sm font-semibold text-ink-900">Ready-made layouts for the whole website, in one tap</legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(LAYOUT_SETS).map(([key, set]) => (
            <button key={key} type="button" onClick={() => change({ layouts: set.make() })} className="min-h-14 rounded-xl border border-stone-300 bg-white p-3 text-left hover:border-forest-900">
              <span className="block text-sm font-semibold text-ink-900">{set.name}</span>
              <span className="block text-xs text-stone-600">{set.note}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div role="group" aria-label="Section" className="flex flex-wrap gap-2">
        {LAYOUT_SECTION_KEYS.map((k) => (
          <button key={k} type="button" aria-pressed={k === section} onClick={() => setSection(k)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${k === section ? "bg-forest-900 text-white" : "border border-stone-300 bg-white text-forest-900 hover:border-forest-900"}`}>
            {LAYOUT_SECTIONS[k].name}
          </button>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 space-y-4">
          <p className="text-sm text-stone-600">Shown on: {LAYOUT_SECTIONS[section].where}.</p>
          <Selector label="Layout" value={l.format} isDisabled={off} onChange={(v) => edit({ format: v as CardLayout["format"] })} options={LAYOUT_FORMATS.map((value) => ({ value, label: LAYOUT_FORMAT_LABELS[value] }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Selector label="Card size" value={l.size} isDisabled={off} onChange={(v) => edit({ size: v as CardLayout["size"] })} options={CARD_SIZES.map((value) => ({ value, label: { small: "Small", medium: "Medium", large: "Large" }[value] }))} />
            <Selector
              label="Columns on computers"
              value={String(l.desktopCols)}
              isDisabled={off || ["row", "zigzag", "timeline", "stack", "postcard", "polaroid", "ticket"].includes(l.format)}
              onChange={(v) => edit({ desktopCols: Number(v) as CardLayout["desktopCols"] })}
              options={["1", "2", "3", "4"].map((value) => ({ value, label: value === "1" ? "1 column" : `${value} columns` }))}
            />
            <Selector
              label="Columns on phones"
              value={String(l.phoneCols)}
              isDisabled={off || !["grid", "mosaic"].includes(l.format)}
              onChange={(v) => edit({ phoneCols: Number(v) as CardLayout["phoneCols"] })}
              options={[
                { value: "1", label: "1 column" },
                { value: "2", label: "2 small columns" },
              ]}
            />
            <Selector label="Photo shape" value={l.shape} isDisabled={off} onChange={(v) => edit({ shape: v as CardLayout["shape"] })} options={(Object.keys(PHOTO_SHAPE_LABELS) as CardLayout["shape"][]).map((value) => ({ value, label: PHOTO_SHAPE_LABELS[value] }))} />
            <Selector label="Photo fit" value={l.fit} isDisabled={off} onChange={(v) => edit({ fit: v as CardLayout["fit"] })} options={opts({ fill: "Fill the space (may trim edges)", whole: "Show the whole picture" })} />
            <Selector label="Keep in view" value={l.focus} isDisabled={off || l.fit === "whole"} onChange={(v) => edit({ focus: v as CardLayout["focus"] })} options={(Object.keys(PHOTO_FOCUS) as CardLayout["focus"][]).map((value) => ({ value, label: { center: "The middle", top: "The top", bottom: "The bottom", left: "The left side", right: "The right side" }[value] }))} />
          </div>
          <div className="space-y-3">
            <Switch label="Photo zooms in a little under the mouse" value={l.zoom} isDisabled={off} onChange={(zoom) => edit({ zoom })} />
            <Switch label="Trip photos change by themselves" description="Trips with more photos (Admin → Trips → Photos) fade from one photo to the next." value={l.slides} isDisabled={off} onChange={(slides) => edit({ slides })} />
            <Switch label="Trip films play inside the cards" description="Only the trips that have a film. Off: the photo stays." value={l.video} isDisabled={off} onChange={(video) => edit({ video })} />
            <Selector
              label="How long each card stays in this section"
              value={String(l.pause)}
              isDisabled={off || !s.rows.auto || !["row", "postcard", "polaroid", "ticket"].includes(l.format)}
              onChange={(v) => edit({ pause: Number(v) })}
              options={[{ value: "0", label: `Same as the whole site (${s.rows.pause} s)` }, ...PAUSE_CHOICES.map((n) => ({ value: String(n), label: `${n} seconds` }))]}
            />
          </div>
          <Button
            variant="secondary"
            label="Use this layout for all sections"
            icon={<Copy className="h-4 w-4" />}
            isDisabled={off}
            onClick={() => change({ layouts: Object.fromEntries(LAYOUT_SECTION_KEYS.map((k) => [k, { ...l }])) as CardLooks["layouts"] })}
          />
        </div>
        <aside aria-label="Preview" className="min-w-0 space-y-2">
          <p className="text-sm font-semibold text-ink-900">Preview</p>
          <style>{cardLooksCss(s, ".card-sample")}</style>
          <div className="card-sample overflow-hidden rounded-2xl border border-stone-300 bg-[#fffefc] p-5">
            <CardSection layout={l} label="Preview" timing={rowTiming(s, section)}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <SampleCard key={`${section}-${i}`} type={sample} i={i} />
              ))}
            </CardSection>
          </div>
          <p className="text-xs text-stone-600">The preview is as wide as this box; on the website the same layout fills the page width.</p>
        </aside>
      </div>
    </div>
  );
}

function BannersPart({ s, off, change }: { s: CardLooks; off: boolean; change: Change }) {
  const b = s.banners;
  const edit = (patch: Partial<CardLooks["banners"]>) => change({ banners: { ...b, ...patch } });
  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">Your own pictures, GIFs and films behind the page titles (set them in Admin → Pictures & videos). Offer posters always show whole, so their words are never cut.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector label="Fit" value={b.fit} isDisabled={off} onChange={(v) => edit({ fit: v as CardLooks["banners"]["fit"] })} options={opts({ fill: "Fill the banner (may trim edges)", whole: "Show the whole picture" })} />
        <Selector label="Keep in view" value={b.focus} isDisabled={off || b.fit === "whole"} onChange={(v) => edit({ focus: v as CardLooks["banners"]["focus"] })} options={(Object.keys(PHOTO_FOCUS) as CardLooks["banners"]["focus"][]).map((value) => ({ value, label: { center: "The middle", top: "The top", bottom: "The bottom", left: "The left side", right: "The right side" }[value] }))} />
        <Switch label="Slow zoom on banner pictures" value={b.motion} isDisabled={off} onChange={(motion) => edit({ motion })} />
        <label className="block text-sm">
          <span className="font-semibold text-ink-900">Darken under the words: {b.dim}%</span>
          <input type="range" min={0} max={70} step={5} value={b.dim} disabled={off} onChange={(e) => edit({ dim: Number(e.target.value) })} className="mt-2 w-full accent-[#0d5f6b]" />
        </label>
      </div>
      <div className="relative aspect-[21/9] max-h-72 w-full overflow-hidden rounded-2xl bg-[#0f2a28]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/media/banners/trips-wide.jpg" alt="" className="absolute inset-0 h-full w-full" style={{ objectFit: b.fit === "whole" ? "contain" : "cover", objectPosition: PHOTO_FOCUS[b.focus] }} />
        <div className="absolute inset-0 bg-black" style={{ opacity: b.dim / 100 }} />
        <p className="absolute bottom-4 left-4 font-display text-2xl font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">Road Trips from Bangalore</p>
      </div>
    </div>
  );
}
