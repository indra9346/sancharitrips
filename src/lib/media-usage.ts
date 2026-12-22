/** Media library files ("media" bucket, "uploads" folder) and how their links are recognised. */
export const MEDIA_BUCKET = "media";
export const MEDIA_FOLDER = "uploads";

/** A library file's link, found inside any text. */
export const FILE_IN_TEXT = new RegExp(`/storage/v1/object/public/${MEDIA_BUCKET}/${MEDIA_FOLDER}/[a-z0-9][a-z0-9.-]{0,120}`, "gi");

/** The same key for every way a file's link is written: its path inside the library. */
export function fileKey(urlOrPath: string): string {
  const m = urlOrPath.match(new RegExp(`(?:/storage/v1/object/public/${MEDIA_BUCKET}/)?(${MEDIA_FOLDER}/[a-z0-9][a-z0-9.-]{0,120})`, "i"));
  return m ? m[1].toLowerCase() : urlOrPath;
}
