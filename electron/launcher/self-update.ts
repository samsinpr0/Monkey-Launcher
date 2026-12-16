import { createHash, verify } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import type { LauncherRelease, Settings } from "../../src/types";
import { launcherManifestUrl } from "../../src/config/launcher.config";
import { publicKey } from "../../src/config/launcher-public.json";
import { downloadURL, updateURL } from "./sources";
import { newer } from "./updater";

export function launcherURL(s: Settings) {
  return updateURL(
    { updates: s.launcherUpdates, lang: s.lang },
    launcherManifestUrl,
  );
}
export function verifyRelease(
  input: unknown,
  key = publicKey,
): LauncherRelease {
  const { release: r, signature } = input as {
    release: LauncherRelease;
    signature: string;
  };
  if (
    !r ||
    typeof signature !== "string" ||
    !verify(
      null,
      Buffer.from(JSON.stringify(r)),
      key,
      Buffer.from(signature, "base64"),
    )
  )
    throw Error("Неверная подпись обновления Monkey Launcher");
  if (
    r.appId !== "team.monkey.launcher" ||
    r.platform !== "win32-x64" ||
    typeof r.version !== "string" ||
    !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(r.version) ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    r.size > 2147483648 ||
    typeof r.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(r.sha256) ||
    typeof r.url !== "string" ||
    r.url.length > 4096 ||
    typeof r.changelog !== "string" ||
    r.changelog.length > 5000
  )
    throw Error("Invalid launcher-manifest.json");
  downloadURL(r.url);
  return r;
}
async function fetchFile(url: string, signal: AbortSignal) {
  const response = await fetch(downloadURL(url), { cache: "no-store", signal });
  if (
    !response.ok ||
    !response.body ||
    !response.url.startsWith("https://") ||
    response.headers.get("content-type")?.includes("text/html")
  ) {
    await response.body?.cancel();
    throw Error(
      "Ссылка не вернула файл. Проверьте доступ или выберите скачанный EXE.",
    );
  }
  return response.body;
}
export async function checkLauncher(url: string, current: string) {
  if (!url) return null;
  const body = await fetchFile(url, AbortSignal.timeout(15000));
  const reader = body.getReader();
  let size = 0;
  const chunks: Buffer[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) {
      await reader.cancel();
      throw Error("Invalid launcher-manifest.json");
    }
    chunks.push(Buffer.from(value));
  }
  let input: unknown;
  try {
    input = JSON.parse(
      Buffer.concat(chunks)
        .toString("utf8")
        .replace(/^\uFEFF/, ""),
    );
  } catch {
    throw Error("Ожидается launcher-manifest.json");
  }
  const r = verifyRelease(input);
  return newer(r.version, current) ? r : null;
}

export async function stageInstaller(
  dir: string,
  release: LauncherRelease,
  source: string | undefined,
  progress: (n: number) => void,
  signal: AbortSignal,
) {
  const temp = await mkdtemp(join(dir, "MonkeyLauncher-"));
  const part = join(temp, "installer.part"),
    exe = join(temp, "Monkey Launcher Setup " + release.version + ".exe");
  try {
    if (source && (await stat(source)).size !== release.size)
      throw Error("Размер EXE не совпадает с релизом");
    const stream = source
      ? createReadStream(source)
      : Readable.fromWeb((await fetchFile(release.url, signal)) as any);
    let total = 0,
      last = -1;
    const hash = createHash("sha256");
    await pipeline(
      stream,
      async function* (chunks) {
        for await (const chunk of chunks) {
          total += chunk.length;
          if (total > release.size)
            throw Error("Размер EXE больше указанного в манифесте");
          hash.update(chunk);
          const percent = Math.floor((total * 100) / release.size);
          if (percent !== last) {
            last = percent;
            progress(percent);
          }
          yield chunk;
        }
      },
      createWriteStream(part, { flags: "wx" }),
      { signal },
    );
    if (total !== release.size || hash.digest("hex") !== release.sha256)
      throw Error("SHA-256: проверка установщика не пройдена");
    await rename(part, exe);
    return { exe, temp };
  } catch (error) {
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
}
