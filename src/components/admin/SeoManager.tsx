"use client";

import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Notice, useAdminContent } from "@/components/admin/kit";
import { AnalyticsForm } from "@/components/admin/SiteContentManager";
import { mergeAnalyticsSettings } from "@/lib/analytics";
import { GUIDE_HUB, GUIDE_PAGES } from "@/lib/places/guide";
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX, mergeSeo } from "@/lib/seo-settings";
import { STATIC_SITEMAP_ROUTES } from "@/lib/sitemap-entries";

type Editor = ReturnType<typeof useAdminContent>;
type Live = { title: string; description: string; canonical: string; schema: number; share: boolean; tag: string };

/** What visitors' browsers and Google read on that page right now. */
async function readPage(path: string): Promise<Live | null> {
  try {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) return null;
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const meta = (q: string) => doc.querySelector(q)?.getAttribute("content") ?? "";
    return {
      title: doc.title,
      description: meta('meta[name="description"]'),
      canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "",
      schema: doc.querySelectorAll('script[type="application/ld+json"]').length,
      share: Boolean(meta('meta[property="og:title"]') && meta('meta[property="og:image"]')),
      tag: /gtag\('config','((?:G|AW)-[A-Z0-9]+)'\)/.exec(html)?.[1] ?? "",
    };
  } catch {
    return null;
  }
}

/** Admin → SEO & Google tag: the Google tag, ownership codes, and search titles and descriptions. */
export function SeoManager({ editor, canEdit }: { editor: Editor; canEdit: boolean }) {
  const settings = editor.content?.settings;
  const trips = editor.content?.trips;
  const saved = useMemo(() => mergeSeo((settings as { seo?: unknown } | undefined)?.seo), [settings]);
  const [path, setPath] = useState("/");
  const [draft, setDraft] = useState<{ title: string; description: string } | null>(null);
  const [live, setLive] = useState<{ path: string; data: Live | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let on = true;
    void readPage(path).then((data) => on && setLive({ path, data }));
    return () => {
      on = false;
    };
  }, [path, tick]);

  const options = useMemo(() => {
    const named = (value: string, label: string) => ({ value, label: `${saved.pages[value] ? "✓ " : ""}${label}` });
    return [
      ...STATIC_SITEMAP_ROUTES.map((r) => named(r || "/", r ? r.slice(1).replaceAll("-", " ") : "Home page")),
      ...(trips ?? []).filter((t) => t.trip.isPublished).map((t) => named(`/trips/${t.trip.slug}`, `Trip: ${t.trip.title}`)),
      ...[GUIDE_HUB, ...GUIDE_PAGES].map((g) => named(g.path, `Guide: ${g.name}`)),
    ];
  }, [saved, trips]);

  if (!settings) return <p className="text-sm text-stone-600">Loading…</p>;

  const text = draft ?? saved.pages[path] ?? { title: "", description: "" };
  const now = live?.path === path ? live.data : null;
  const edit = (patch: Partial<typeof text>) => {
    setNotice(null);
    setDraft({ ...text, ...patch });
  };
  async function save(next: { title: string; description: string }) {
    setBusy(true);
    const pages = { ...saved.pages };
    if (next.title.trim() || next.description.trim()) pages[path] = { title: next.title.trim(), description: next.description.trim() };
    else delete pages[path];
    const r = await editor.save("settings.save", { key: "seo", value: { pages } });
    setBusy(false);
    if (!r.ok) return setNotice({ kind: "error", text: r.error });
    setDraft(null);
    setNotice({ kind: "ok", text: "Saved. Google shows new words after it reads the page again, usually within days." });
    setTick((t) => t + 1);
  }
  const shownTitle = text.title.trim() || now?.title || "";
  const shownDescription = text.description.trim() || now?.description || "";
  const check = (ok: boolean, label: string) => (
    <li className="flex items-center gap-1.5">
      {ok ? <CheckCircle2 className="h-4 w-4 text-[#1f8a5b]" aria-hidden="true" /> : <XCircle className="h-4 w-4 text-[#c8264f]" aria-hidden="true" />} {label}
    </li>
  );

  return (
    <div className="space-y-6">
      <section aria-labelledby="seo-pages" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
        <div>
          <h2 id="seo-pages" className="font-display text-xl font-semibold text-ink-900">Page titles and descriptions</h2>
          <p className="mt-1 text-sm text-stone-600">Every page already has its own. Write your own only where you want to change it; empty boxes keep the built-in words, which follow live prices.</p>
        </div>
        <Selector label="Page" value={path} onChange={(v) => { setPath(v); setDraft(null); setNotice(null); }} options={options} />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <TextInput label="Search title" description={`${text.title.trim().length} characters. Best up to 60.`} placeholder={now?.title} value={text.title} isDisabled={!canEdit} onChange={(v) => edit({ title: v.slice(0, SEO_TITLE_MAX) })} />
            <TextArea label="Search description" description={`${text.description.trim().length} characters. Best 120 to 158.`} placeholder={now?.description} rows={4} value={text.description} isDisabled={!canEdit} onChange={(v) => edit({ description: v.slice(0, SEO_DESCRIPTION_MAX) })} />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" label={busy ? "Saving…" : "Save"} isDisabled={!canEdit || busy || !draft} onClick={() => void save(text)} />
              {saved.pages[path] && <Button variant="secondary" label="Use the built-in words" isDisabled={!canEdit || busy} onClick={() => void save({ title: "", description: "" })} />}
            </div>
            {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
          </div>
          <div className="space-y-3">
            <div className="rounded-xl border border-stone-200 p-4" aria-label="How it can look on Google">
              <p className="text-xs text-stone-600">www.sancharitrips.com{path === "/" ? "" : path.replaceAll("/", " › ")}</p>
              <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{shownTitle.length > 60 ? `${shownTitle.slice(0, 58)}…` : shownTitle}</p>
              <p className="mt-1 text-sm leading-relaxed text-[#4d5156]">{shownDescription.length > 158 ? `${shownDescription.slice(0, 156)}…` : shownDescription}</p>
            </div>
            {now && (
              <ul className="grid gap-1.5 text-sm text-ink-900 sm:grid-cols-2">
                {check(now.title.length > 0, "Title")}
                {check(now.description.length > 0, "Description")}
                {check(now.canonical !== "", "Canonical address")}
                {check(now.share, "Share picture (OG)")}
                {check(now.schema > 0, `Schema markup (${now.schema})`)}
                {check(now.tag !== "", now.tag ? `Google tag ${now.tag}` : "Google tag not added yet")}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="seo-tag" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 id="seo-tag" className="font-display text-xl font-semibold text-ink-900">Google tag (gtag) and Search Console</h2>
        <AnalyticsForm key={JSON.stringify(settings.analytics)} initial={mergeAnalyticsSettings(settings.analytics)} editor={editor} canEdit={canEdit} />
      </section>

      <section aria-labelledby="seo-links" className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 id="seo-links" className="font-display text-xl font-semibold text-ink-900">Check it yourself</h2>
        <p className="text-sm text-stone-600">The sitemap and robots file update by themselves when trips, stories or videos change.</p>
        <div className="flex flex-wrap gap-2">
          {[
            ["/sitemap.xml", "Sitemap"],
            ["/robots.txt", "robots.txt"],
            ["https://search.google.com/search-console?resource_id=sc-domain:sancharitrips.com", "Search Console"],
            [`https://search.google.com/test/rich-results?url=${encodeURIComponent(`https://www.sancharitrips.com${path}`)}`, "Test this page's schema"],
            [`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://www.sancharitrips.com${path}`)}`, "Page speed"],
          ].map(([href, label]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> {label}
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
