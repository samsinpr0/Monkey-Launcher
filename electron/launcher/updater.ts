import {
  mkdir,
  readFile,
  writeFile,
  rename,
  rm,
  readdir,
  lstat,
  mkdtemp,
} from "node:fs/promises";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import type { Manifest, Pack, Game } from "../../src/types";
import { githubFetch, downloadURL } from "./sources";
export const json = async <T>(p: string): Promise<T> =>
  JSON.parse(await readFile(p, "utf8"));
export async function save(p: string, v: unknown) {
  await writeFile(p + ".tmp", JSON.stringify(v, null, 2));
  await rename(p + ".tmp", p);
}
export function validGame(p: Game) {
  return (
    /^1\.\d{1,2}(\.\d{1,2})?$/.test(p.minecraftVersion) &&
    ["Fabric", "Forge", "NeoForge", "Vanilla"].includes(p.loader) &&
    (p.loader === "Vanilla" ||
      /^\d+(\.\d+){1,4}(-[a-z0-9]+)?$/i.test(p.loaderVersion))
  );
}
export function newer(a: string, b: string) {
  const y = b.split(".").map(Number);
  for (const [i, x] of a.split(".").map(Number).entries())
    if (x !== y[i]) return x > y[i];
  return false;
}
function https(url: string) {
  if (new URL(url).protocol !== "https:") throw Error("HTTPS required");
  return url;
}
export function validate(m: Manifest, local = false) {
  if (
    !validGame(m) ||
    !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(m.packVersion) ||
    !Array.isArray(m.files) ||
    m.files.length > 20000 ||
    ![m.changelog].flat().every((x) => typeof x === "string")
  )
    throw Error("Некорректный манифест");
  const seen = new Set<string>();
  for (const f of m.files) {
    const key = f.path.toLowerCase();
    if (
      !/^(mods|config)\//.test(f.path) ||
      f.path
        .split("/")
        .some(
          (x) =>
            !x ||
            /[\\:*?"<>|\x00-\x1f]|[. ]$/.test(x) ||
            /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x),
        ) ||
      key.endsWith(".disabled") ||
      seen.has(key) ||
      !Number.isSafeInteger(f.size) ||
      f.size < 0 ||
      f.size > 2147483648 ||
      !/^([\da-f]{64})$/.test(f.sha256)
    )
      throw Error("Недопустимый файл: " + f.path);
    if (!local) downloadURL(f.url);
    seen.add(key);
  }
  return m;
}
async function request(url: string, timeout: number) {
  const response = await githubFetch(url, AbortSignal.timeout(timeout));
  if (!response.ok || !response.body) throw Error("HTTP " + response.status);
  https(response.url);
  if (
    response.headers.get("content-type")?.toLowerCase().includes("text/html")
  ) {
    await response.body.cancel();
    throw Error(
      "Вместо файла пришла страница сайта. Проверьте доступ по ссылке и лимиты скачивания.",
    );
  }
  return response;
}
export async function check(manifestUrl: string) {
  if (!manifestUrl) return null;
  const response = await request(manifestUrl, 15000);
  const reader = response.body!.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 10 * 1024 * 1024) {
      await reader.cancel();
      throw Error("Манифест больше 10 МБ");
    }
    chunks.push(Buffer.from(value));
  }
  let data: Manifest;
  try {
    data = JSON.parse(
      Buffer.concat(chunks)
        .toString("utf8")
        .replace(/^\uFEFF/, ""),
    );
  } catch {
    throw Error("Ожидается файл modpack-manifest.json");
  }
  return validate(data);
}
async function digest(p: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(p)) hash.update(chunk);
  return hash.digest("hex");
}
import { meter, type Report } from "./progress";
async function list(root: string, dir: string): Promise<string[]> {
  const found: string[] = [];
  if (!existsSync(join(root, dir))) return found;
  if ((await lstat(join(root, dir))).isSymbolicLink()) throw Error(dir);
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = dir + "/" + entry.name;
    if (entry.isSymbolicLink()) throw Error(path);
    if (entry.isDirectory()) found.push(...(await list(root, path)));
    else found.push(path);
  }
  return found;
}
// Prepare all files before touching the live instance. Keep previous files until commit.
export async function apply(
  root: string,
  m: Manifest,
  report: Report,
  reset = false,
  bundle?: string,
  personal: string[] = [],
) {
  validate(m, !!bundle);
  const old = [...(await list(root, "mods")), ...(await list(root, "config"))];
  const temp = await mkdtemp(join(dirname(root), ".update-")),
    stage = join(temp, "new");
  const changes = new Set<string>(),
    keep = new Set<string>(),
    backups: string[] = [],
    installed: string[] = [];
  try {
    const queue: { path: string; f: Manifest["files"][number] }[] = [];
    const scan = meter(report, "hash");
    let i = 0;
    for (const f of m.files) {
      const path =
        !reset && existsSync(join(root, f.path + ".disabled"))
          ? f.path + ".disabled"
          : f.path;
      keep.add(path.toLowerCase());
      const file = join(root, path);
      if (!existsSync(file) || (await digest(file)) !== f.sha256)
        queue.push({ path, f });
      scan(
        ++i,
        m.files.length,
        bundle ? "bundle" : "disk",
        "files",
        i === m.files.length,
      );
    }
    const transfer = meter(report, bundle ? "copy" : "download");
    const total = queue.reduce((sum, x) => sum + x.f.size, 0);
    let done = 0;
    for (const { path, f } of queue) {
      const target = join(stage, path);
      await mkdir(dirname(target), { recursive: true });
      transfer(
        done,
        total,
        bundle ? "bundle" : new URL(downloadURL(f.url)).hostname,
      );
      const res = bundle ? null : await request(f.url, 180000);
      const source = res ? new URL(res.url).hostname : "bundle";
      let bytes = 0;
      await pipeline(
        bundle ? createReadStream(join(bundle, f.path)) : (res!.body as any),
        async function* (chunks) {
          for await (const chunk of chunks) {
            bytes += chunk.length;
            if (bytes > f.size) throw Error(f.path);
            done += chunk.length;
            transfer(done, total, source, "bytes", done === total);
            yield chunk;
          }
        },
        createWriteStream(target),
      );

      if (
        (await lstat(target)).size !== f.size ||
        (await digest(target)) !== f.sha256
      )
        throw Error("SHA-256: " + path);
      changes.add(path);
    }
    report("commit", 0);
    const { files, ...pack } = m;
    await mkdir(stage, { recursive: true });
    await save(join(stage, "pack.json"), pack);
    changes.add("pack.json");
    if (!reset)
      for (const file of personal) {
        keep.add(file.toLowerCase());
        keep.add(file.toLowerCase() + ".disabled");
      }
    const remove = old.filter(
      (x) => (reset || x.startsWith("mods/")) && !keep.has(x.toLowerCase()),
    );
    for (const path of new Set([...remove, ...changes])) {
      const file = join(root, path),
        bak = join(temp, "old", path);
      if (existsSync(file)) {
        await mkdir(dirname(bak), { recursive: true });
        await rename(file, bak);
        backups.push(path);
      }
    }
    for (const path of changes) {
      const file = join(root, path);
      await mkdir(dirname(file), { recursive: true });
      await rename(join(stage, path), file);
      installed.push(path);
    }
  } catch (error) {
    for (const path of installed.reverse()) await rm(join(root, path));
    for (const path of backups.reverse())
      await rename(join(temp, "old", path), join(root, path));
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
  await rm(temp, { recursive: true, force: true });
}
export async function bundled(dir: string, report: Report = () => {}) {
  const pack = await json<Pack>(join(dir, "pack.json"));
  const files = [] as Manifest["files"];
  const scan = meter(report, "hash");
  const paths = [
    ...(await list(dir, "mods")),
    ...(await list(dir, "config")),
  ].filter((path) => !path.endsWith(".disabled"));
  for (const path of paths) {
    scan(files.length, paths.length, "bundle", "files");
    const p = join(dir, path);
    files.push({
      path,
      url: "https://localhost/",
      sha256: await digest(p),
      size: (await lstat(p)).size,
    });
  }
  return { ...pack, files };
}
