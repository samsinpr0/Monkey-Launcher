import { createHash } from "node:crypto";
import { existsSync, createWriteStream } from "node:fs";
import { open, rm, rename, lstat, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { meter, type Report } from "./progress";
import { save, json } from "./updater";
import type {
  CatalogKind,
  CatalogRequest,
  Profile,
  Project,
  Commands,
} from "../../src/types";

const forge = "https://api.curseforge.com/v1/",
  mr = "https://api.modrinth.com/v2/";
const loaders = { Vanilla: 0, Forge: 1, Fabric: 4, NeoForge: 6 };
const limit = 256 * 1024 * 1024;
const ua = "samsinpr0/Monkey-Launcher/1.7.0 (github.com/samsinpr0/Monkey-Pack)";
function check(p: Profile, a: CatalogRequest) {
  if (
    !["mods", "shaderpacks"].includes(a.kind) ||
    !["curseforge", "modrinth"].includes(a.provider) ||
    a.profile !== p.id
  )
    throw Error("Invalid catalog request");
  if (a.kind === "mods" && p.loader === "Vanilla")
    throw Error(
      "Для модов выберите профиль с загрузчиком / Choose a mod loader",
    );
}
function params(p: Profile, k: CatalogKind) {
  return {
    gameVersion: p.minecraftVersion,
    ...(k === "mods" ? { modLoaderType: String(loaders[p.loader]) } : {}),
  };
}
async function get(key: string | undefined, path: string) {
  const r = await fetch((key === undefined ? mr : forge) + path, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
    headers: { "User-Agent": ua, ...(key ? { "x-api-key": key } : {}) },
  });
  if (key && (r.status === 403 || r.status === 401))
    throw Error("Проверьте ключ CurseForge / Check CurseForge key");
  if (r.status === 429)
    throw Error("Слишком много запросов. Повторите позже / Try later");
  if (!r.ok) throw Error("HTTP " + r.status);
  return r.json();
}
let shaderClass: number | undefined;
async function getShaderClass(key: string) {
  if (shaderClass) return shaderClass;
  const result = await get(key, "categories?gameId=432&classesOnly=true");
  const shaders = result.data.find(
    (c: { slug: string }) => c.slug === "shaders",
  );
  if (!Number.isSafeInteger(shaders?.id))
    throw Error("CurseForge: Shaders unavailable");
  shaderClass = shaders.id;
  return shaderClass;
}
const issued = new Set<string>();
const ticket = (a: CatalogRequest, id: string) =>
  [a.profile, a.kind, a.provider, id].join(":");
export async function search(
  p: Profile,
  a: Commands["searchCatalog"],
  key: string,
): Promise<Project[]> {
  check(p, a);
  if (
    typeof a.query !== "string" ||
    a.query.length > 100 ||
    !Number.isInteger(a.page) ||
    a.page < 0 ||
    a.page > 99
  )
    throw Error("Invalid query");
  const offset = String(a.page * 12);
  let projects: Project[];
  if (a.provider === "curseforge") {
    if (!key) throw Error("CurseForge API key");
    const q = new URLSearchParams({
      gameId: "432",
      classId: a.kind === "mods" ? "6" : String(await getShaderClass(key)),
      searchFilter: a.query,
      ...params(p, a.kind),
      pageSize: "12",
      index: offset,
      sortField: "6",
      sortOrder: "desc",
    });
    const { data } = await get(key, "mods/search?" + q);
    projects = data.map((x: any) => ({
      id: String(x.id),
      title: x.name,
      slug: x.slug,
      summary: x.summary,
      author: x.authors?.[0]?.name || "",
      image: x.logo?.thumbnailUrl || "",
      downloads: x.downloadCount,
    }));
  } else {
    const facets = [
      ["project_type:" + (a.kind === "mods" ? "mod" : "shader")],
      ["versions:" + p.minecraftVersion],
      ["categories:" + (a.kind === "mods" ? p.loader.toLowerCase() : "iris")],
    ];
    const q = new URLSearchParams({
      query: a.query,
      limit: "12",
      offset,
      facets: JSON.stringify(facets),
      index: a.query ? "relevance" : "downloads",
    });
    const { hits } = await get(undefined, "search?" + q);
    projects = hits.map((x: any) => ({
      id: x.project_id,
      title: x.title,
      slug: x.slug,
      summary: x.description,
      author: x.author,
      image: x.icon_url || "",
      downloads: x.downloads,
    }));
  }
  for (const x of projects) {
    if (issued.size > 600) issued.delete(issued.keys().next().value!);
    issued.add(ticket(a, x.id));
  }
  return projects;
}

export function checkName(file: string, kind: CatalogKind) {
  if (
    !file ||
    file.length > 215 ||
    /[<>:"/\\|?*\x00-\x1f]/.test(file) ||
    /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file) ||
    !file.toLowerCase().endsWith(kind === "mods" ? ".jar" : ".zip")
  )
    throw Error("Недопустимое имя файла / Invalid file");
}
export function forgeURL(url: string) {
  if (!URL.canParse(url)) return false;
  const u = new URL(url);
  return (
    u.protocol === "https:" &&
    !u.username &&
    !u.password &&
    !u.port &&
    u.hostname.endsWith(".forgecdn.net")
  );
}
export async function catalogFiles(
  root: string,
): Promise<Record<string, string>> {
  const path = join(root, ".catalog.json");
  if (!existsSync(path)) return {};
  const info = await lstat(path);
  if (!info.isFile() || info.size > 2000000)
    throw Error("Invalid catalog index");
  const entries = await json<Record<string, string>>(path);
  return Object.fromEntries(
    Object.entries(entries).filter(
      ([id, f]) =>
        /^(modrinth|curseforge):[A-Za-z0-9_-]+$/.test(id) &&
        /^(mods|shaderpacks)\/[^/\\:]+(\.jar|\.zip)$/i.test(f) &&
        (existsSync(join(root, f)) || existsSync(join(root, f + ".disabled"))),
    ),
  );
}
export async function commitFile(
  root: string,
  kind: CatalogKind,
  temp: string,
  name: string,
  id: string,
) {
  checkName(name, kind);
  const dir = join(root, kind);
  if ((await lstat(dir)).isSymbolicLink()) throw Error("Invalid directory");
  const target = join(dir, name),
    file = await open(temp, "r");
  try {
    const header = Buffer.alloc(4);
    await file.read(header, 0, 4, 0);
    const size = (await file.stat()).size;
    if (size > limit || size < 22 || header.readUInt32LE() !== 0x04034b50)
      throw Error("Повреждённый архив / Invalid archive");
  } finally {
    await file.close();
  }
  const index = await catalogFiles(root);
  if (index[id] || existsSync(target) || existsSync(target + ".disabled"))
    throw Error("Уже установлено / Already installed");
  await rename(temp, target);
  try {
    await save(join(root, ".catalog.json"), {
      ...index,
      [id]: kind + "/" + name,
    });
  } catch (e) {
    await rm(target, { force: true });
    throw e;
  }
}
export async function install(
  root: string,
  p: Profile,
  a: Commands["installContent"],
  key: string,
  report: Report,
) {
  check(p, a);
  if (!/^[A-Za-z0-9]+$/.test(a.id) || !issued.has(ticket(a, a.id)))
    throw Error("Повторите поиск / Search again");
  const id = a.provider + ":" + a.id;
  if ((await catalogFiles(root))[id])
    throw Error("Уже установлено / Already installed");
  const cf = a.provider === "curseforge";
  let name: string, url: string, size: number, digest: string;
  const missing = "Нет совместимого файла / No compatible file";
  if (cf) {
    if (!key || !/^\d+$/.test(a.id)) throw Error("CurseForge API key");
    const q = new URLSearchParams(params(p, a.kind));
    const { data } = await get(key, "mods/" + a.id + "/files?" + q);
    const candidates = data.filter(
      (x: any) =>
        x.isAvailable !== false &&
        x.gameVersions.includes(p.minecraftVersion) &&
        (a.kind !== "mods" || x.gameVersions.includes(p.loader)),
    );
    const f = candidates.find((x: any) => x.releaseType === 1) || candidates[0];
    if (!f) throw Error(missing);
    if (!f.downloadUrl)
      throw Error(
        "Скачивание доступно только на CurseForge / Download on CurseForge",
      );
    name = f.fileName;
    url = f.downloadUrl;
    size = f.fileLength;
    digest = f.hashes.find((x: any) => x.algo === 1)?.value;
  } else {
    const loader = a.kind === "mods" ? p.loader.toLowerCase() : "iris";
    const q = new URLSearchParams({
      loaders: JSON.stringify([loader]),
      game_versions: JSON.stringify([p.minecraftVersion]),
    });
    const versions = await get(undefined, "project/" + a.id + "/version?" + q);
    const v =
      versions.find((x: any) => x.version_type === "release") || versions[0];
    if (
      !v ||
      !v.game_versions.includes(p.minecraftVersion) ||
      !v.loaders.includes(loader)
    )
      throw Error(missing);
    const f = v.files.find((x: any) => x.primary) || v.files[0];
    name = f.filename;
    url = f.url;
    size = f.size;
    digest = f.hashes.sha512;
  }
  checkName(name, a.kind);
  if (
    !Number.isSafeInteger(size) ||
    size < 22 ||
    size > limit ||
    !digest ||
    !(cf ? forgeURL(url) : url.startsWith("https://cdn.modrinth.com/data/"))
  )
    throw Error("Invalid file metadata");
  const temp = await mkdtemp(join(root, ".content-")),
    part = join(temp, "pending");
  try {
    const send = meter(report, "download"),
      source = new URL(url).hostname;
    send(0, size, source);
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(180000),
      headers: { "User-Agent": ua },
    });
    if (!r.ok || !r.body) throw Error("HTTP " + r.status);
    const hash = createHash(cf ? "sha1" : "sha512");
    let bytes = 0;
    await pipeline(
      Readable.fromWeb(r.body as any),
      async function* (chunks) {
        for await (const chunk of chunks) {
          bytes += chunk.length;
          if (bytes > size) throw Error("Invalid size");
          hash.update(chunk);
          send(bytes, size, source, "bytes", bytes === size);
          yield chunk;
        }
      },
      createWriteStream(part, { flags: "wx" }),
    );
    if (bytes !== size || hash.digest("hex") !== digest.toLowerCase())
      throw Error("Ошибка проверки файла / Checksum mismatch");
    await commitFile(root, a.kind, part, name, id);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
