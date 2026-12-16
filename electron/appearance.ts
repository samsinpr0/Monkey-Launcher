import { encodeBanner, type Loop } from "./banner";
import { app, BrowserWindow, dialog, nativeImage, shell } from "electron";
import { join, extname } from "node:path";
import { readFile, rename, writeFile, stat, rm } from "node:fs/promises";
import { existsSync } from "node:fs";

export const artDir = join(
  app.getPath("appData"),
  ".monkey-launcher",
  "appearance",
);
const iconFile = join(artDir, "icon.png");
const defaultIcon = join(__dirname, "../dist/icon.png");
const bannerFile = (profile: string) => join(artDir, profile + ".jpg");
const icoFile = join(artDir, "icon.ico");
const cache = new Map<string, string>();
async function data(file: string, type: string) {
  if (cache.has(file)) return cache.get(file);
  if (!existsSync(file)) return;
  const value =
    "data:image/" +
    type +
    ";base64," +
    (await readFile(file)).toString("base64");
  cache.set(file, value);
  return value;
}
const loopFile = (profile: string) => join(artDir, profile + ".loop.json");
let lastLoop: { profile: string; loop: Loop } | undefined;
export async function artwork(profile: string) {
  const path = loopFile(profile);
  if (existsSync(path)) {
    if (lastLoop?.profile !== profile)
      lastLoop = { profile, loop: JSON.parse(await readFile(path, "utf8")) };
    return {
      icon: await data(iconFile, "png"),
      customBanner: lastLoop.loop.poster,
      animatedBanner: lastLoop.loop.video,
    };
  }
  return {
    icon: await data(iconFile, "png"),
    customBanner: await data(bannerFile(profile), "jpeg"),
  };
}
async function replace(file: string, bytes: Buffer) {
  await writeFile(file + ".tmp", bytes, { flag: "w" });
  await rename(file + ".tmp", file);
  cache.delete(file);
}
// A Windows ICO directory with one 256 x 256 PNG entry.
function ico(png: Buffer) {
  const h = Buffer.alloc(22);
  h.writeUInt16LE(1, 2);
  h.writeUInt16LE(1, 4);
  h.writeUInt16LE(1, 10);
  h.writeUInt16LE(32, 12);
  h.writeUInt32LE(png.length, 14);
  h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]);
}
export function applyWindowIcon(win: BrowserWindow, reset = false) {
  const custom = existsSync(iconFile);
  win.setIcon(custom ? iconFile : defaultIcon);
  if (process.platform !== "win32" || !app.isPackaged || (!custom && !reset))
    return;
  for (const base of [
    app.getPath("desktop"),
    join(
      app.getPath("appData"),
      "Microsoft",
      "Windows",
      "Start Menu",
      "Programs",
    ),
  ]) {
    const path = join(base, "Monkey Launcher.lnk");
    if (!existsSync(path)) continue;
    try {
      const current = shell.readShortcutLink(path);
      if (current.target.toLowerCase() === process.execPath.toLowerCase()) {
        shell.writeShortcutLink(path, "update", {
          target: current.target,
          icon: custom ? icoFile : process.execPath,
          iconIndex: 0,
        });
      }
    } catch (e) {
      console.warn("Shortcut", e);
    }
  }
}
export async function importArt(
  win: BrowserWindow,
  kind: "banner" | "icon" | "resetIcon",
  profile: string,
  en: boolean,
) {
  if (kind === "resetIcon") {
    await rm(iconFile, { force: true });
    cache.delete(iconFile);
    applyWindowIcon(win, true);
    await rm(icoFile, { force: true });
    return true;
  }
  if (kind !== "banner" && kind !== "icon") throw Error("Invalid image type");
  const extensions = [
    "png",
    "jpg",
    "jpeg",
    ...(kind === "icon" ? ["ico"] : ["mp4", "webm", "gif"]),
  ];
  const { filePaths } = await dialog.showOpenDialog(win, {
    properties: ["openFile"],
    filters: [
      {
        name:
          kind === "banner"
            ? en
              ? "Images and videos"
              : "Изображения и видео"
            : en
              ? "Images"
              : "Изображения",
        extensions,
      },
    ],
  });
  const file = filePaths[0];
  if (!file) return false;
  const ext = extname(file).slice(1).toLowerCase();
  if (kind === "banner" && ["gif", "mp4", "webm"].includes(ext)) {
    if ((await stat(file)).size > 128 * 1024 * 1024)
      throw Error(
        en
          ? "Video or GIF must be under 128 MB"
          : "Видео или GIF должно быть до 128 МБ",
      );
    const exe = join(
      app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "build"),
      "media",
      "ffmpeg.exe",
    );
    let loop: Loop;
    try {
      loop = await encodeBanner(exe, file, artDir);
    } catch (e) {
      console.error("Banner encoding failed", e);
      throw Error(
        en
          ? "Cannot process the banner. Check the MP4, WebM or GIF file."
          : "Не удалось обработать баннер. Проверьте файл MP4, WebM или GIF.",
      );
    }
    await replace(loopFile(profile), Buffer.from(JSON.stringify(loop)));
    lastLoop = { profile, loop };
    return true;
  }
  if (
    !extensions.includes(extname(file).slice(1).toLowerCase()) ||
    (await stat(file)).size > 16 * 1024 * 1024
  )
    throw Error(
      en
        ? "Choose a supported image up to 16 MB"
        : "Выберите подходящую картинку до 16 МБ",
    );
  const img =
    extname(file).toLowerCase() === ".ico"
      ? nativeImage.createFromPath(file)
      : nativeImage.createFromBuffer(await readFile(file));
  const { width, height } = img.getSize();
  if (img.isEmpty() || width * height > 40000000)
    throw Error(
      en
        ? "Invalid image or over 40 MP"
        : "Картинка повреждена или больше 40 Мп",
    );
  if (kind === "banner") {
    const ratio = Math.min(1, 2560 / width, 1600 / height);
    const scaled = img.resize({
      width: Math.max(1, Math.round(width * ratio)),
      height: Math.max(1, Math.round(height * ratio)),
      quality: "best",
    });
    await replace(bannerFile(profile), scaled.toJPEG(93));
    await rm(loopFile(profile), { force: true });
    lastLoop = undefined;
  } else {
    const side = Math.min(width, height);
    const square = img
      .crop({
        x: Math.floor((width - side) / 2),
        y: Math.floor((height - side) / 2),
        width: side,
        height: side,
      })
      .resize({ width: 256, height: 256, quality: "best" });
    const png = square.toPNG();
    await replace(icoFile, ico(png));
    await replace(iconFile, png);
    applyWindowIcon(win);
  }
  return true;
}
