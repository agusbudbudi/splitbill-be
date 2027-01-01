import { HttpError } from "./errors.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

/**
 * A blog thumbnail is rendered by the web and used as og:image, so it must be
 * a public https URL or a site path. Rejects http:// and local hosts: an admin
 * running locally uploads to the local Blobs sandbox, and saving that URL to
 * the production database breaks the live article (happened 2027-01-02).
 * Empty stays allowed (the web falls back to a default image).
 */
export function assertPublicThumbnail(thumbnail) {
  if (thumbnail === undefined || thumbnail === null || thumbnail === "") return;
  if (typeof thumbnail !== "string") {
    throw new HttpError(400, "Thumbnail harus berupa URL");
  }
  if (thumbnail.startsWith("/") && !thumbnail.startsWith("//")) return;

  let url;
  try {
    url = new URL(thumbnail);
  } catch {
    throw new HttpError(400, "URL thumbnail tidak valid");
  }
  if (url.protocol !== "https:" || LOCAL_HOSTS.has(url.hostname)) {
    throw new HttpError(
      400,
      "Thumbnail harus URL https publik. Gambar yang diupload dari admin lokal hanya ada di komputer itu, upload ulang dari admin production.",
    );
  }
}
