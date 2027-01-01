"use client";

import { Button } from "@astryxdesign/core/Button";
import { Switch } from "@astryxdesign/core/Switch";
import { useEffect, useMemo, useState } from "react";
import type { MediaNotice } from "@/components/admin/SiteMediaManager";
import { Notice, Panel, useAdminContent } from "@/components/admin/kit";
import { LAYOUT_SECTIONS, LAYOUT_SECTION_KEYS, mergeCardLooks, type CardLooks, type LayoutSection } from "@/lib/card-looks";

type Editor = ReturnType<typeof useAdminContent>;

// "Re-opening soon" is not shown on the website any more, so it has no switch here.
const SECTIONS = LAYOUT_SECTION_KEYS.filter((k) => k !== "soon");

/**
 * Admin → Sliding rows: which card rows on the website move by themselves. One switch for the
 * whole site, and one per section. Visitors can always swipe, drag or use the arrows, whatever is
 * chosen here; this only decides whether a row also slides on its own.
 */
export function SlidingRowsManager({ editor, canEdit }: { editor: Editor; canEdit: boolean }) {
  const { content } = editor;
  const saved = useMemo(() => (content ? mergeCardLooks((content.settings as { cardLooks?: unknown }).cardLooks) : null), [content]);
  const [draft, setDraft] = useState<CardLooks | null>(null);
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
  const setSection = (k: LayoutSection, auto: boolean) => setDraft({ ...s, layouts: { ...s.layouts, [k]: { ...s.layouts[k], auto } } });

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
    <Panel title="Sliding rows" description="Choose which rows of cards on the website slide by themselves. Visitors can always swipe them or use the arrows. Nothing changes on the website until you press Save.">
      <Switch
        label="Rows slide by themselves"
        description="The main switch for the whole website. Off: every row stays still until a visitor swipes it."
        value={s.rows.auto}
        isDisabled={!canEdit}
        onChange={(auto) => setDraft({ ...s, rows: { ...s.rows, auto } })}
      />
      <div className="mt-4 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
        {SECTIONS.map((k) => (
          <div key={k} className="px-4 py-3">
            <Switch
              label={LAYOUT_SECTIONS[k].name}
              description={s.rows.auto ? LAYOUT_SECTIONS[k].where : `${LAYOUT_SECTIONS[k].where}. Turn on the main switch first.`}
              value={s.rows.auto && s.layouts[k].auto !== false}
              isDisabled={!canEdit || !s.rows.auto}
              onChange={(auto) => setSection(k, auto)}
            />
          </div>
        ))}
      </div>
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {canEdit && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button label="Save sliding rows" variant="primary" isDisabled={!dirty || busy} onClick={save} />
          {dirty && <Button label="Undo changes" variant="secondary" isDisabled={busy} onClick={() => setDraft(null)} />}
        </div>
      )}
    </Panel>
  );
}
