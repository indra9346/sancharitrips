"use client";

import { Button } from "@astryxdesign/core/Button";
import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MediaNotice } from "@/components/admin/SiteMediaManager";
import { makeStrip, openStripSource, stripGeometry, type StripCut, type StripSource } from "@/lib/admin/strip-maker";
import { uploadMedia } from "@/lib/admin/upload-media";

export interface StripFiles {
  url: string;
  phoneUrl: string;
  posterUrl: string;
}

/** Choose any video, GIF or picture, pick the part to show, and it is cut to fill the top bar. */
export function StripMaker({ value, canEdit, onDone, onNotice, saveLabel }: { value: StripFiles; canEdit: boolean; onDone: (f: StripFiles) => void; onNotice: (n: MediaNotice) => void; saveLabel: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<StripSource | null>(null);
  const [cut, setCut] = useState<StripCut>({ position: 50, height: 28 });
  const [step, setStep] = useState("");
  const [pct, setPct] = useState(0);
  const busy = step !== "";
  useEffect(() => () => source?.close(), [source]);

  async function choose(f: File) {
    onNotice(null);
    try {
      const s = await openStripSource(f);
      setFile(f);
      setSource(s);
      // A long picture is used whole; a normal video starts with the middle band.
      setCut({ position: 50, height: Math.min(100, Math.max(10, Math.round(((s.width / s.height) * 100) / 6.5))) });
    } catch (err) {
      onNotice({ kind: "error", text: err instanceof Error ? err.message : "This file can't be read." });
    }
  }

  async function make() {
    if (!file || !source) return;
    onNotice(null);
    setPct(0);
    setStep("Making the strip");
    try {
      const r = await makeStrip(file, source, cut, setPct);
      setStep("Uploading");
      setPct(0);
      const up = async (f: File | null) => (f ? (await uploadMedia(f)).url : "");
      const posterUrl = await up(r.still);
      setPct(20);
      const phoneUrl = await up(r.phoneVideo);
      setPct(50);
      const url = await up(r.video);
      onDone(url ? { url, phoneUrl, posterUrl } : { url: posterUrl, phoneUrl: "", posterUrl: "" });
      setSource(null);
      setFile(null);
      onNotice({ kind: "ok", text: `Your strip is ready. See it in the preview, then press “${saveLabel}”.` });
    } catch (err) {
      onNotice({ kind: "error", text: err instanceof Error ? err.message : "The strip could not be made." });
    } finally {
      setStep("");
    }
  }

  const g = source && stripGeometry(source.width, source.height, cut);
  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3">
      <div>
        <p className="text-sm font-semibold text-forest-900">Your own video, GIF or picture</p>
        <p className="mt-0.5 text-xs leading-snug text-stone-600">Any shape and size. It is cut into the long bar, made to repeat and scroll to the left, and made small for phones. The first 8 seconds of a video are used.</p>
      </div>
      {source && g && (
        <div className="space-y-3">
          <div className="relative mx-auto max-w-md overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${source.width} / ${source.height}` }}>
            {source.kind === "video" ? (
              <video src={source.url} muted loop autoPlay playsInline className="h-full w-full" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={source.url} alt="" className="h-full w-full" />
            )}
            <span className="absolute inset-x-0 top-0 bg-black/65" style={{ height: `${(g.y / source.height) * 100}%` }} />
            <span className="absolute inset-x-0 border-y-2 border-[#ffd166]" style={{ top: `${(g.y / source.height) * 100}%`, height: `${(g.h / source.height) * 100}%` }} />
            <span className="absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${100 - ((g.y + g.h) / source.height) * 100}%` }} />
          </div>
          <p className="text-xs text-stone-600">The bright part between the two lines fills the bar.</p>
          <label className="block text-sm font-semibold text-ink-900">
            Move the bright part up or down
            <input type="range" min={0} max={100} value={cut.position} disabled={busy} onChange={(e) => setCut({ ...cut, position: Number(e.target.value) })} className="mt-1 h-9 w-full accent-forest-900" />
          </label>
          <label className="block text-sm font-semibold text-ink-900">
            Closer or wider
            <input type="range" min={10} max={100} value={cut.height} disabled={busy} onChange={(e) => setCut({ ...cut, height: Number(e.target.value) })} className="mt-1 h-9 w-full accent-forest-900" />
          </label>
        </div>
      )}
      {busy && (
        <div className="space-y-1" aria-live="polite">
          <p className="text-xs font-semibold text-forest-900">
            {step}… {pct}%. Keep this page open.
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full rounded-full bg-forest-800" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {source && <Button size="sm" variant="primary" label="Fit it into the bar" isDisabled={busy} onClick={() => void make()} />}
          <Button size="sm" variant={source ? "secondary" : "primary"} label={source || value.url ? "Choose another file" : "Choose a file"} icon={<Upload className="h-4 w-4" />} isDisabled={busy} onClick={() => input.current?.click()} />
          <input
            ref={input}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,image/gif,image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            data-testid="strip-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void choose(f);
            }}
          />
        </div>
      )}
    </div>
  );
}
