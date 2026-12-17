import type { Settings } from "../../src/types";
import { manifestUrl } from "../../src/config/launcher.config";
import { version } from "../../package.json";

const hosts = new Set([
  "github.com",
  "raw.githubusercontent.com",
  "api.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "github-releases.githubusercontent.com",
]);
export function downloadURL(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !hosts.has(url.hostname)
  )
    throw Error("GitHub HTTPS URL required");
  return url.href;
}
export async function githubFetch(input: string, signal: AbortSignal) {
  let url = downloadURL(input);
  for (let step = 0; step < 8; step++) {
    const response = await fetch(url, {
      headers: { "User-Agent": "Monkey-Launcher/" + version },
      redirect: "manual",
      cache: "no-store",
      signal,
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) throw Error("GitHub redirect without Location");
    url = downloadURL(new URL(location, url).href);
  }
  throw Error("Too many GitHub redirects");
}
export function restoreSource(value: Settings["updates"]): Settings["updates"] {
  if (value?.source === "off") return { source: "off", https: "" };
  if (value?.source === "https" && typeof value.https === "string") {
    try {
      const https = downloadURL(value.https.trim());
      if (
        https !==
        "https://github.com/samsinpr0/Monkey-Launcher/releases/latest/download/launcher-manifest.json"
      )
        return { source: "https", https };
    } catch {
      /* Retired providers fall back to the GitHub channel. */
    }
  }
  return { source: "default", https: "" };
}
export function updateURL(
  s: Pick<Settings, "updates" | "lang">,
  owner = manifestUrl,
) {
  const { source, https } = s.updates;
  if (source === "off") return "";
  if (source === "default") return owner ? downloadURL(owner) : "";
  if (source === "https" && typeof https === "string" && https.length <= 4096) {
    try {
      return downloadURL(https.trim());
    } catch {}
  }
  throw Error(
    s.lang === "en"
      ? "Enter a direct GitHub link"
      : "Укажите прямую ссылку GitHub",
  );
}
