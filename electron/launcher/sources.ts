import type { Settings } from "../../src/types";
import { manifestUrl } from "../../src/config/launcher.config";

const idPattern = /^[A-Za-z0-9_-]{10,200}$/;
function parseHTTPS(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("HTTPS required");
  return url;
}
function isDrive(url: URL) {
  return ["drive.google.com", "drive.usercontent.google.com"].includes(
    url.host,
  );
}
export function driveDownload(input: string) {
  let id = input.trim(),
    key = "";
  if (!idPattern.test(id)) {
    const url = parseHTTPS(id);
    if (!isDrive(url)) throw Error("Google Drive URL required");
    const match = url.pathname.match(
      /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/,
    );
    id =
      match?.[1] ??
      (/^\/(?:open|uc|download)\/?$/.test(url.pathname)
        ? url.searchParams.get("id") || ""
        : "");
    key = url.searchParams.get("resourcekey") || "";
  }
  if (!idPattern.test(id)) throw Error("Google Drive file required");
  const out = new URL("https://drive.usercontent.google.com/download");
  out.searchParams.set("id", id);
  out.searchParams.set("export", "download");
  if (key) out.searchParams.set("resourcekey", key);
  return out.href;
}
export function downloadURL(value: string) {
  const url = parseHTTPS(value);
  return isDrive(url) ? driveDownload(value) : url.href;
}
export function updateURL(
  s: Pick<Settings, "updates" | "lang">,
  owner = manifestUrl,
) {
  const { source, drive, https } = s.updates;
  const en = s.lang === "en";
  if (
    typeof drive !== "string" ||
    typeof https !== "string" ||
    drive.length > 4096 ||
    https.length > 4096
  )
    throw Error("Invalid update source");
  switch (source) {
    case "off":
      return "";
    case "default":
      return owner ? downloadURL(owner) : "";
    case "drive":
      try {
        return driveDownload(drive);
      } catch {
        throw Error(
          en
            ? "Paste a Google Drive file link or ID, not a folder."
            : "Нужна ссылка на файл Google Диска или его ID. Ссылка на папку не подходит.",
        );
      }
    case "https":
      try {
        return downloadURL(https.trim());
      } catch {
        throw Error(
          en
            ? "Enter an HTTPS manifest URL."
            : "Укажите HTTPS-ссылку на манифест.",
        );
      }
    default:
      throw Error("Invalid update source");
  }
}
