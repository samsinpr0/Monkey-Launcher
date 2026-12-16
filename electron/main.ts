import { search, install, catalogFiles } from "./launcher/catalog";
import { browse, curseKey, saveKey } from "./curse";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { join, basename, extname, isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, copyFile, lstat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { updateURL } from "./launcher/sources";
import { version as launcherVersion } from "../package.json";
import { rm } from "node:fs/promises";
import {
  launcherURL,
  checkLauncher,
  stageInstaller,
} from "./launcher/self-update";
import {
  previousLauncher,
  previousPack,
  launcherManifestUrl,
  manifestUrl,
} from "../src/config/launcher.config";
import type {
  LauncherRelease,
  Profile,
  Settings,
  Pack,
  Commands,
  EventData,
  State,
  Manifest,
} from "../src/types";
import {
  apply,
  bundled,
  save,
  json,
  check,
  newer,
  validGame,
} from "./launcher/updater";
import { applyWindowIcon, artwork, artDir, importArt } from "./appearance";
import {
  ensureJava,
  findJava,
  managedExe,
  versionOf,
  requiredJava,
} from "./launcher/runtime";
import { ram, free, play } from "./launcher/java";
const root = join(app.getPath("appData"), ".monkey-launcher"),
  instances = join(root, "instances"),
  builtin = "monkey-pack";
const bundle = join(
  app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "resources"),
  "bundled-pack",
);
const javaArchive = join(
  app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "build"),
  "java",
  "temurin-21.zip",
);
const settingsFile = join(root, "settings.json"),
  profilesFile = join(root, "profiles.json");
let settings: Settings = {
  launcherUpdates: { source: "default", https: "", drive: "" },
  updates: { source: "default", https: "", drive: "" },
  gradient: false,
  gradientEnd: "#3b82f6",
  gradientAngle: 120,
  font: "auto",
  wallpaper: false,
  theme: "modern",
  fit: "cover",
  position: 50,
  shade: 0,
  motion: true,
  banners: {},
  nick: "Player",
  accounts: ["Player"],
  active: builtin,
  min: 1024,
  max: Math.min(8192, Math.floor(ram() / 2048) * 1024),
  lang: "ru",
  accent: "green",
  java: "",
  args: "",
  width: 1280,
  height: 720,
};
let pendingLauncher: LauncherRelease | null = null,
  launcherSeq = 0,
  transfer: AbortController | undefined;
let profiles: Profile[] = [],
  pack: Pack,
  win: BrowserWindow,
  busy = false,
  running = false,
  remote: Manifest | null = null;
const folder = () => join(instances, settings.active);
const emit = (e: EventData) => {
  if (win && !win.isDestroyed()) win.webContents.send("status", e);
};
const report: import("./launcher/progress").Report = (
  stage,
  progress,
  transfer,
) => emit({ stage, progress, transfer });
async function ensure(dir: string) {
  await mkdir(dir, { recursive: true });
  if ((await lstat(dir)).isSymbolicLink()) throw Error("Symbolic link: " + dir);
}
async function init() {
  await ensure(instances);
  await ensure(artDir);
  const base = join(instances, builtin);
  await ensure(base);
  if (!existsSync(join(base, "pack.json")))
    await apply(base, await bundled(bundle, report), report, false, bundle);
  pack = await json<Pack>(join(base, "pack.json"));
  if (existsSync(profilesFile)) profiles = await json(profilesFile);
  else await save(profilesFile, []);
  profiles = profiles.filter(
    (p) => /^[0-9a-f-]{36}$/.test(p.id) && validGame(p),
  );
  if (existsSync(settingsFile))
    settings = { ...settings, ...(await json<Settings>(settingsFile)) };
  for (const [feed, old, url] of [
    [settings.updates, previousPack, manifestUrl],
    [settings.launcherUpdates, previousLauncher, launcherManifestUrl],
  ] as const) {
    if (url !== old && feed.source === "https" && feed.https === old)
      feed.https = url;
  }
  if (!profiles.some((p) => p.id === settings.active))
    settings.active = builtin;
  await save(settingsFile, settings);
}
const all = (): Profile[] => [
  { ...pack, id: builtin, name: "Monkey Pack" },
  ...profiles,
];
async function state(): Promise<State> {
  const dir = folder();
  await ensure(dir);
  async function files(kind: string) {
    const path = join(dir, kind);
    await ensure(path);
    return (await readdir(path, { withFileTypes: true }))
      .filter(
        (x) =>
          x.isFile() &&
          (kind === "mods"
            ? /\.jar(\.disabled)?$/i
            : /\.zip(\.disabled)?$/i
          ).test(x.name),
      )
      .map((x) => x.name);
  }
  const need = requiredJava(
    all().find((p) => p.id === settings.active)!.minecraftVersion,
  );
  const runtime = await findJava(root, "", need);
  const manualVersion = await versionOf(settings.java);
  return {
    pack,
    settings,
    profiles: all(),
    shaderpacks: await files("shaderpacks"),
    installed: await catalogFiles(dir),
    curseReady: !!(await curseKey(root)),
    mods: await files("mods"),
    resourcepacks: await files("resourcepacks"),
    ram: ram(),
    free: free(),
    runtime,
    runtimeVersion: await versionOf(runtime),
    hasJava21: need === 21 ? !!runtime : !!(await findJava(root, "", 21)),
    managedJava: runtime === managedExe(root),
    manualVersion,
    configured: !!updateURL(settings),
    ownerConfigured: !!manifestUrl,
    launcherConfigured: !!launcherURL(settings),
    launcherOwner: !!launcherManifestUrl,
    launcherVersion,
    ...(await artwork(settings.active)),
  };
}
function validateSettings(s: Settings) {
  updateURL(s);
  launcherURL(s);
  const nick = /^[a-zA-Z0-9_]{3,16}$/;
  if (
    !s.banners ||
    typeof s.banners !== "object" ||
    Array.isArray(s.banners) ||
    Object.entries(s.banners).some(
      ([id, value]) =>
        !all().some((p) => p.id === id) ||
        !["portrait", "knight", "custom"].includes(value),
    ) ||
    !all().some((x) => x.id === s.active) ||
    (s.accounts.length
      ? !nick.test(s.nick) || !s.accounts.includes(s.nick)
      : s.nick !== "") ||
    !s.accounts.every((x) => nick.test(x)) ||
    ![s.min, s.max, s.width, s.height].every(Number.isSafeInteger) ||
    s.min < 512 ||
    s.max > ram() ||
    s.max < s.min ||
    s.width < 640 ||
    s.height < 360 ||
    s.width > 16384 ||
    s.height > 16384 ||
    !["ru", "en"].includes(s.lang) ||
    (!["green", "gold"].includes(s.accent) &&
      !/^#[0-9a-f]{6}$/i.test(s.accent)) ||
    typeof s.gradient !== "boolean" ||
    !/^#[0-9a-f]{6}$/i.test(s.gradientEnd) ||
    !Number.isInteger(s.gradientAngle) ||
    s.gradientAngle < 0 ||
    s.gradientAngle > 360 ||
    !["snow", "frost", "modern", "xp", "vista", "retro"].includes(s.theme) ||
    !["cover", "contain"].includes(s.fit) ||
    typeof s.motion !== "boolean" ||
    typeof s.wallpaper !== "boolean" ||
    ![
      "inter",
      "rubik",
      "nunito",
      "montserrat",
      "comfortaa",
      "jetbrains-mono",
      "auto",
      "manrope",
      "tahoma",
      "consolas",
      "segoe",
    ].includes(s.font) ||
    ![s.position, s.shade].every(Number.isInteger) ||
    s.shade < 0 ||
    s.shade > 80 ||
    s.position < 0 ||
    s.position > 100 ||
    typeof s.args !== "string" ||
    s.args.length > 4096 ||
    (s.java && (!isAbsolute(s.java) || !/^java\.exe$/i.test(basename(s.java))))
  )
    throw Error(
      settings.lang === "ru"
        ? "Проверьте ник, Java, разрешение и RAM"
        : "Check nickname, Java, resolution and RAM",
    );
}
async function sync(reset: boolean) {
  report("check", 2);
  const m = reset ? await check(updateURL(settings)) : remote;
  if (m && !newer(pack.packVersion, m.packVersion))
    await apply(
      folder(),
      m,
      report,
      reset,
      undefined,
      Object.values(await catalogFiles(folder())),
    );
  else if (reset) {
    const local = await bundled(bundle, report);
    if (newer(pack.packVersion, local.packVersion))
      throw Error("Нет манифеста текущей версии");
    await apply(folder(), local, report, true, bundle);
  } else throw Error("Проверьте обновления");
  pack = await json(join(folder(), "pack.json"));
  remote = null;
}
async function action(key: keyof Commands, arg: any) {
  switch (key) {
    case "installLauncher": {
      const release = pendingLauncher;
      if (
        !release ||
        !newer(release.version, launcherVersion) ||
        !["download", "local"].includes(arg)
      )
        throw Error("Сначала проверьте обновления лаунчера");
      let local: string | undefined;
      if (arg === "local") {
        const selection = await dialog.showOpenDialog(win, {
          properties: ["openFile"],
          filters: [{ name: "Monkey Launcher Setup", extensions: ["exe"] }],
        });
        local = selection.filePaths[0];
        if (!local) break;
      }
      const controller = new AbortController();
      transfer = controller;
      let staged: Awaited<ReturnType<typeof stageInstaller>> | undefined;
      try {
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(30 * 60 * 1000),
        ]);
        staged = await stageInstaller(
          app.getPath("temp"),
          release,
          local,
          (n) => report("installer", n),
          signal,
        );
        signal.throwIfAborted();
        transfer = undefined;
        const en = settings.lang === "en";
        const decision = await dialog.showMessageBox(win, {
          type: "question",
          title: "Monkey Launcher",
          message:
            (en ? "Install version " : "Установить версию ") +
            release.version +
            "?",
          detail: en
            ? "Publisher update signature and SHA-256 verified. The launcher will close and the installer will open."
            : "Подпись манифеста и SHA-256 установщика проверены. Лаунчер закроется, затем откроется мастер установки.",
          buttons: en ? ["Install", "Cancel"] : ["Установить", "Отмена"],
          defaultId: 0,
          cancelId: 1,
        });
        if (decision.response === 0) {
          const failure = await shell.openPath(staged.exe);
          if (failure) throw Error(failure);
          staged = undefined;
          app.exit(0);
        }
      } catch (e) {
        if (!controller.signal.aborted) throw e;
      } finally {
        transfer = undefined;
        if (staged) await rm(staged.temp, { recursive: true, force: true });
      }
      break;
    }
    case "art": {
      if (
        (await importArt(win, arg, settings.active, settings.lang === "en")) &&
        arg === "banner"
      ) {
        settings.banners[settings.active] = "custom";
        await save(settingsFile, settings);
      }
      break;
    }
    case "save": {
      const changed = updateURL(settings) !== updateURL(arg);
      const changedLauncher = launcherURL(settings) !== launcherURL(arg);
      validateSettings(arg);
      await save(settingsFile, arg);
      settings = arg;
      if (changedLauncher) {
        launcherSeq++;
        pendingLauncher = null;
      }
      if (changed) {
        remote = null;
        checkId++;
      }
      break;
    }
    case "create": {
      if (
        !validGame(arg) ||
        typeof arg.name !== "string" ||
        !arg.name.trim() ||
        arg.name.length > 48
      )
        throw Error("Invalid profile");
      const p = { ...arg, id: randomUUID() };
      profiles.push(p);
      await save(profilesFile, profiles);
      settings.active = p.id;
      await save(settingsFile, settings);
      break;
    }
    case "installJava": {
      await ensureJava(root, javaArchive, "", 21, settings.lang === "en", emit);
      break;
    }
    case "java":
      return (
        (
          await dialog.showOpenDialog(win, {
            properties: ["openFile"],
            filters: [{ name: "java.exe", extensions: ["exe"] }],
          })
        ).filePaths[0] || ""
      );
    case "folder":
      await shell.openPath(folder());
      break;
    case "curseKey":
      await saveKey(root, arg);
      break;
    case "curseSite":
    case "installContent": {
      if (!["mods", "shaderpacks"].includes(arg.kind))
        throw Error("Invalid category");
      await ensure(join(folder(), arg.kind));
      if (key === "curseSite")
        await browse(win, folder(), arg, report, settings.lang === "en");
      else
        await install(
          folder(),
          all().find((p) => p.id === settings.active)!,
          arg,
          await curseKey(root),
          report,
        );
      break;
    }
    case "toggle":
    case "add": {
      const kind = key === "add" ? arg : arg.kind;
      if (kind !== "mods" && kind !== "resourcepacks" && kind !== "shaderpacks")
        throw Error("Invalid directory");
      const dir = join(folder(), kind),
        ext = kind === "mods" ? "jar" : "zip";
      await ensure(dir);
      if (key === "add") {
        const result = await dialog.showOpenDialog(win, {
          properties: ["openFile", "multiSelections"],
          filters: [{ name: ext, extensions: [ext] }],
        });
        for (const path of result.filePaths) {
          if (extname(path).toLowerCase() !== "." + ext) throw Error(path);
          await copyFile(path, join(dir, basename(path)), 1);
        }
      } else {
        const file = arg.file as string;
        if (
          !(await state())[
            kind as "mods" | "resourcepacks" | "shaderpacks"
          ].includes(file)
        )
          throw Error("Invalid file");
        const target = join(
          dir,
          file.endsWith(".disabled") ? file.slice(0, -9) : file + ".disabled",
        );
        if (existsSync(target)) throw Error(target);
        await rename(join(dir, file), target);
      }
      break;
    }
    case "reset":
      if (settings.active !== builtin) throw Error("Monkey Pack only");
      await sync(true);
      break;
    case "play": {
      if (!settings.nick)
        throw Error(
          settings.lang === "ru" ? "Добавьте никнейм" : "Add a nickname",
        );
      validateSettings(settings);
      if (arg && settings.active === builtin) await sync(false);
      const child = await play(
        root,
        javaArchive,
        folder(),
        all().find((p) => p.id === settings.active)!,
        settings,
        emit,
      );
      running = true;
      if (child.pid && child.exitCode === null) win.minimize();
      emit({ running: true, progress: 100 });
      const end = (msg: string) => {
        if (!running) return;
        running = false;
        if (!win.isDestroyed() && win.isMinimized()) win.restore();
        emit({ running: false, log: msg });
      };
      child.once("error", (e) => end("ERROR " + e.message));
      child.once("exit", (code) =>
        end((code ? "ERROR " : "") + "Minecraft • " + code),
      );
      break;
    }
  }
  return state();
}
let checkId = 0;
let initialized: Promise<void>;
const url =
  !app.isPackaged && process.argv.includes("--dev")
    ? "http://127.0.0.1:5173/"
    : pathToFileURL(join(__dirname, "../dist/index.html")).href;
ipcMain.handle("launcher", async (event, key: keyof Commands, arg) => {
  if (
    event.senderFrame !== win.webContents.mainFrame ||
    event.senderFrame.url !== url
  )
    throw Error("Invalid origin");
  if (key === "window") {
    if (arg === "min") win.minimize();
    if (arg === "max") win.isMaximized() ? win.unmaximize() : win.maximize();
    if (arg === "close") win.close();
    return;
  }
  await initialized;
  if (key === "searchCatalog")
    return search(
      all().find((p) => p.id === settings.active)!,
      arg,
      await curseKey(root),
    );
  if (key === "cancelLauncher") {
    transfer?.abort();
    return;
  }
  if (key === "checkLauncher") {
    if (transfer) throw Error("Busy");
    const seq = ++launcherSeq;
    pendingLauncher = null;
    const release = await checkLauncher(launcherURL(settings), launcherVersion);
    if (seq !== launcherSeq) return null;
    pendingLauncher = release;
    return release;
  }
  if (key === "check") {
    const requestId = ++checkId;
    remote = null;
    const m = await check(updateURL(settings));
    if (requestId !== checkId) return null;
    remote = m && newer(m.packVersion, pack.packVersion) ? m : null;
    if (!remote) return null;
    const { files, ...meta } = remote;
    return meta;
  }
  if (busy || (running && !["folder", "state"].includes(key)))
    throw Error("Minecraft занят / Busy");
  busy = true;
  try {
    return await action(key, arg);
  } catch (e) {
    if (
      e instanceof Error &&
      /fetch failed|ENOTFOUND|ECONN|timeout|download|HTTP|UND_ERR/i.test(
        e.message,
      )
    ) {
      emit({ log: "ERROR " + e.message });
      throw Error(
        settings.lang === "ru"
          ? "Не удалось скачать файлы. Проверьте интернет и повторите попытку."
          : "Download failed. Check your connection and try again.",
      );
    }
    throw e;
  } finally {
    busy = false;
  }
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win) {
      win.restore();
      win.focus();
    }
  });
  app
    .whenReady()
    .then(async () => {
      initialized = init();
      win = new BrowserWindow({
        width: 1220,
        height: 800,
        minWidth: 990,
        minHeight: 700,
        frame: false,
        backgroundColor: "#0F1115",
        icon: join(__dirname, "../dist/icon.png"),
        webPreferences: {
          preload: join(__dirname, "preload.cjs"),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      win.on("close", (e) => {
        if (busy || running) {
          e.preventDefault();
          win.minimize();
        }
      });
      await Promise.all([initialized, win.loadURL(url)]);
      applyWindowIcon(win);
    })
    .catch((e) => {
      dialog.showErrorBox("Monkey Launcher", String(e));
      app.exit(1);
    });
}
