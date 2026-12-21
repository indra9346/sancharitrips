/**
 * Turns any video, GIF or picture into the long thin strip behind the top bar, inside the browser:
 * a band is cut out of the file, its left and right edges are blended so it can repeat side by
 * side, it glides to the left by exactly one repeat, and the end is blended into the beginning.
 * The result is small and silent, and always fills the bar on every screen.
 */

export const STRIP_H = 96;
export const STRIP_W = 2880;
const PHONE_W = 900;
const FPS = 24;
const MAX_SECONDS = 8;
/** Blend at the loop's end, in seconds. */
const FADE = 1;

export interface StripCut {
  /** Where the band sits in the picture: 0 = top, 100 = bottom. */
  position: number;
  /** Height of the band, 10–100 % of the picture. Smaller = closer. */
  height: number;
}

export interface StripSource {
  kind: "video" | "gif" | "picture";
  width: number;
  height: number;
  /** Seconds of one round; 0 for a picture. */
  duration: number;
  /** For the preview in Admin. */
  url: string;
  close: () => void;
}

/** The band to cut, in the source's own pixels, and the width of one repeat on the strip. */
export function stripGeometry(width: number, height: number, cut: StripCut) {
  const h = Math.max(8, (height * Math.min(100, Math.max(10, cut.height))) / 100);
  const y = (height - h) * (Math.min(100, Math.max(0, cut.position)) / 100);
  const full = Math.max(48, Math.round((width * STRIP_H) / h));
  // Blended edge: a part of the picture's own width, never more than 60 px.
  const overlap = Math.min(60, Math.round(full * 0.12));
  return { y, h, full, overlap, tile: full - overlap };
}

/** A film type this browser can write. MP4 first: every phone plays it. */
export function recorderType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.4d0028", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

function once(el: HTMLVideoElement, ok: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("This video can't be read here. Save it as MP4 and try again."));
    };
    const cleanup = () => {
      el.removeEventListener(ok, done);
      el.removeEventListener("error", fail);
      window.clearTimeout(timer);
    };
    const timer = window.setTimeout(fail, 15_000);
    el.addEventListener(ok, done);
    el.addEventListener("error", fail);
  });
}

async function openVideo(url: string): Promise<HTMLVideoElement> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  const ready = once(v, "loadeddata");
  v.src = url;
  await ready;
  return v;
}

/** Reads the size and length of a chosen file. */
export async function openStripSource(file: File): Promise<StripSource> {
  const url = URL.createObjectURL(file);
  const close = () => URL.revokeObjectURL(url);
  try {
    if (file.type.startsWith("video/")) {
      const v = await openVideo(url);
      const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : MAX_SECONDS;
      return { kind: "video", width: v.videoWidth, height: v.videoHeight, duration, url, close };
    }
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    return { kind: file.type === "image/gif" ? "gif" : "picture", width, height, duration: 0, url, close };
  } catch (err) {
    close();
    throw err instanceof Error && err.message.startsWith("This video") ? err : new Error(`Couldn't read "${file.name}". Use an MP4 video, a GIF, or a JPG, PNG or WebP picture.`);
  }
}

type Frame = { image: CanvasImageSource; until: number };

/** Every picture of a GIF with its time. Only where the browser offers it; otherwise the first picture is used. */
async function gifFrames(file: File): Promise<Frame[]> {
  type Decoder = { tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null }; decode: (o: { frameIndex: number }) => Promise<{ image: CanvasImageSource & { duration: number | null; close: () => void } }>; close: () => void };
  const Ctor = (window as unknown as { ImageDecoder?: new (o: { data: ArrayBuffer; type: string }) => Decoder }).ImageDecoder;
  if (!Ctor) return [];
  const decoder = new Ctor({ data: await file.arrayBuffer(), type: file.type });
  await decoder.tracks.ready;
  const count = Math.min(200, decoder.tracks.selectedTrack?.frameCount ?? 0);
  const frames: Frame[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    at += Math.max(0.02, (image.duration ?? 100_000) / 1_000_000);
    frames.push({ image: await createImageBitmap(image as ImageBitmapSource), until: at });
    image.close();
  }
  decoder.close();
  return frames;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare the strip. Try Chrome on a computer.");
  ctx.imageSmoothingQuality = "high";
  return [c, ctx];
}

const toFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type.split(";")[0] });
const still = (c: HTMLCanvasElement) => new Promise<File>((resolve, reject) => c.toBlob((b) => (b ? resolve(toFile(b, "top-bar-still.webp")) : reject(new Error("The still picture could not be made."))), "image/webp", 0.72));

export interface StripResult {
  /** Empty for a picture (the picture itself glides on the website). */
  video: File | null;
  phoneVideo: File | null;
  still: File;
}

export async function makeStrip(file: File, source: StripSource, cut: StripCut, onProgress: (pct: number) => void): Promise<StripResult> {
  const g = stripGeometry(source.width, source.height, cut);
  const [band, bandCtx] = canvas(g.full, STRIP_H);
  const [tile, tileCtx] = canvas(g.tile, STRIP_H);
  const [edge, edgeCtx] = canvas(g.overlap, STRIP_H);
  const fade = edgeCtx.createLinearGradient(0, 0, g.overlap, 0);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "transparent");

  /** One repeat: the band, with its right edge blended over its left edge. */
  const drawTile = (paint: (ctx: CanvasRenderingContext2D, put: (img: CanvasImageSource) => void) => void) => {
    paint(bandCtx, (img) => bandCtx.drawImage(img, 0, g.y, source.width, g.h, 0, 0, g.full, STRIP_H));
    tileCtx.drawImage(band, 0, 0);
    edgeCtx.globalCompositeOperation = "source-over";
    edgeCtx.clearRect(0, 0, g.overlap, STRIP_H);
    edgeCtx.drawImage(band, g.tile, 0, g.overlap, STRIP_H, 0, 0, g.overlap, STRIP_H);
    edgeCtx.globalCompositeOperation = "destination-in";
    edgeCtx.fillStyle = fade;
    edgeCtx.fillRect(0, 0, g.overlap, STRIP_H);
    tileCtx.drawImage(edge, 0, 0);
  };

  const frames = source.kind === "gif" ? await gifFrames(file).catch(() => []) : [];
  if (source.kind === "picture" || (source.kind === "gif" && frames.length < 2)) {
    const bitmap = await createImageBitmap(file);
    drawTile((_, put) => put(bitmap));
    bitmap.close();
    onProgress(100);
    return { video: null, phoneVideo: null, still: await still(tile) };
  }

  const type = recorderType();
  if (!type) throw new Error("This browser can't make films. Open Admin in Chrome or Edge on a computer.");

  let round: number;
  let paintAt: (t: number) => void;
  let begin = async () => {};
  let end = () => {};
  if (source.kind === "gif") {
    const loop = frames[frames.length - 1].until;
    round = loop * Math.max(1, Math.round(5 / loop));
    paintAt = (t) => drawTile((_, put) => put((frames.find((f) => f.until > t % loop) ?? frames[0]).image));
  } else {
    const length = Math.min(MAX_SECONDS, source.duration);
    const blend = Math.min(FADE, length / 4);
    round = length - blend;
    // `a` plays the film from `blend` on; `b` plays its first second again while the end fades into it.
    const [a, b] = await Promise.all([openVideo(source.url), openVideo(source.url)]);
    const ready = once(a, "seeked");
    a.currentTime = blend;
    await ready;
    let second = false;
    begin = () => a.play();
    end = () => {
      for (const v of [a, b]) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
    };
    paintAt = (t) =>
      drawTile((ctx, put) => {
        put(a);
        const left = round - t;
        if (left < blend) {
          if (!second) {
            second = true;
            void b.play().catch(() => undefined);
          }
          ctx.globalAlpha = Math.min(1, 1 - left / blend);
          put(b);
          ctx.globalAlpha = 1;
        }
      });
  }

  // One round moves the strip by whole repeats, so the end meets the beginning.
  const repeats = Math.max(1, Math.round((round * 55) / g.tile));
  const outputs = [STRIP_W, PHONE_W].map((w) => {
    const [c, ctx] = canvas(w, STRIP_H);
    return { w, c, ctx };
  });
  const paintOut = (t: number) => {
    const shift = ((t / round) * repeats * g.tile) % g.tile;
    for (const o of outputs) for (let x = -shift; x < o.w; x += g.tile) o.ctx.drawImage(tile, x, 0);
  };

  try {
    paintAt(0);
    paintOut(0);
    const poster = await still(tile);
    const recorders = outputs.map((o, i) => {
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(o.c.captureStream(FPS), { mimeType: type, videoBitsPerSecond: i === 0 ? 900_000 : 420_000 });
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      const done = new Promise<File>((resolve, reject) => {
        rec.onerror = () => reject(new Error("The film could not be made. Try again."));
        rec.onstop = () => {
          const base = type.split(";")[0];
          resolve(toFile(new Blob(chunks, { type: base }), `top-bar${i ? "-phone" : ""}.${base === "video/mp4" ? "mp4" : "webm"}`));
        };
      });
      return { rec, done };
    });
    await begin();
    for (const r of recorders) r.rec.start();
    const t0 = performance.now();
    await new Promise<void>((resolve, reject) => {
      const id = window.setInterval(() => {
        const t = (performance.now() - t0) / 1000;
        if (document.visibilityState !== "visible") {
          window.clearInterval(id);
          return reject(new Error("Keep this page open while the film is made, then try again."));
        }
        if (t >= round) {
          window.clearInterval(id);
          return resolve();
        }
        paintAt(t);
        paintOut(t);
        onProgress(Math.min(99, Math.round((t / round) * 100)));
      }, 1000 / FPS);
    }).finally(() => recorders.forEach((r) => r.rec.stop()));
    const [video, phoneVideo] = await Promise.all(recorders.map((r) => r.done));
    onProgress(100);
    if (video.size < 2000) throw new Error("The film came out empty. Try another video, or Chrome on a computer.");
    return { video, phoneVideo, still: poster };
  } finally {
    end();
  }
}
