import { readFile, mkdir, copyFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { existsSync } from "node:fs";

const repo = process.argv[2] === "launcher" ? "samsinpr0/Monkey-Launcher" : "samsinpr0/Monkey-Pack";
const load = async (path) =>
  JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, ""));
const action = process.argv[2];
const tuple = (v) => v.split(".").map(Number);
function compare(a, b) {
  const x = tuple(a),
    y = tuple(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
if (action === "pack") {
  const root = resolve("git/Monkey-Pack");
  const pack = await load(join(root, "pack.json"));
  const current = join(root, "modpack-manifest.json");
  const old = existsSync(current) ? await load(current) : null;
  if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(pack.packVersion))
    throw Error("В pack.json укажи номер версии в формате 1.0.3");
  if (old && compare(pack.packVersion, old.packVersion) < 0)
    throw Error(
      "Версия ниже " +
        old.packVersion +
        ". Увеличь packVersion в git/Monkey-Pack/pack.json, например до " +
        old.packVersion.replace(/\d+$/, (s) => Number(s) + 1),
    );
  if (old && compare(pack.packVersion, old.packVersion) === 0)
    console.warn(
      "Версия совпадает с прошлым манифестом. Для нового обновления увеличь packVersion и запусти ещё раз.",
    );
  process.argv.splice(
    2,
    Infinity,
    "https://raw.githubusercontent.com/" + repo + "/main/",
    root,
  );
  await import("./generate-manifest.mjs");
} else if (action === "launcher") {
  const { version } = await load("package.json");
  const name = "Monkey-Launcher-Setup-" + version + ".exe";
  const file = resolve("release", "Monkey Launcher Setup " + version + ".exe");
  if (!existsSync(file))
    throw Error("Сначала собери установщик версии " + version);
  const url =
    "https://github.com/" +
    repo +
    "/releases/download/v" +
    version +
    "/" +
    name;
  const notes = await readFile("launcher-changelog.txt", "utf8");
  process.argv.splice(2, Infinity, url, notes.trim());
  await import("./launcher-release.mjs");
  const dir = resolve("release", "github", "v" + version);
  await mkdir(dir, { recursive: true });
  await copyFile(file, join(dir, name));
  await copyFile(
    "release/launcher-manifest.json",
    join(dir, "launcher-manifest.json"),
  );
  console.log("GitHub Releases: v" + version, dir);
} else throw Error("Choose pack or launcher");
