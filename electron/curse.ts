import { BrowserWindow, dialog, safeStorage, session, shell } from "electron";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { checkName, commitFile, forgeURL } from "./launcher/catalog";
import type { Commands } from "../src/types";
import { meter, type Report } from "./launcher/progress";

export async function curseKey(root: string) {
  if (process.env.CURSEFORGE_API_KEY) return process.env.CURSEFORGE_API_KEY;
  try {
    return safeStorage.decryptString(await readFile(join(root, "curse.key")));
  } catch {
    return "";
  }
}
export async function saveKey(root: string, key: string) {
  const path = join(root, "curse.key");
  if (key === "") return rm(path, { force: true });
  if (
    typeof key !== "string" ||
    !/^[!-~]{12,512}$/.test(key) ||
    !safeStorage.isEncryptionAvailable()
  )
    throw Error("Invalid key");
  await writeFile(path, safeStorage.encryptString(key));
}

export async function browse(
  parent: BrowserWindow,
  root: string,
  a: Commands["curseSite"],
  report: Report,
  en: boolean,
) {
  if (
    !["mods", "shaderpacks"].includes(a.kind) ||
    typeof a.query !== "string" ||
    a.query.length > 100
  )
    throw Error("Invalid category");
  const url =
    "https://www.curseforge.com/minecraft/search?" +
    new URLSearchParams({
      class: a.kind === "mods" ? "mc-mods" : "shaders",
      search: a.query,
    });
  if (a.external) {
    await shell.openExternal(url);
    return;
  }
  const ses = session.fromPartition("curseforge-catalog");
  ses.setPermissionRequestHandler((_w, _p, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  const browser = new BrowserWindow({
    parent,
    modal: true,
    width: 1150,
    height: 790,
    autoHideMenuBar: true,
    title: "CurseForge",
    webPreferences: {
      session: ses,
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
  });
  const allowed = (s: string) =>
    s.startsWith("https://www.curseforge.com/") ||
    s.startsWith("https://curseforge.com/") ||
    forgeURL(s);
  browser.webContents.setWindowOpenHandler(({ url }) => {
    if (allowed(url)) void browser.loadURL(url).catch(() => {});
    return { action: "deny" };
  });
  browser.webContents.on("will-navigate", (e, u) => {
    if (!allowed(u)) e.preventDefault();
  });
  browser.webContents.on("will-redirect", (e, u) => {
    if (!allowed(u)) e.preventDefault();
  });
  const temp = await mkdtemp(join(root, ".curse-"));
  try {
    await new Promise<void>((resolve, reject) => {
      let pending = false;
      browser.on("closed", () => {
        if (!pending) resolve();
      });
      ses.on("will-download", (event, item, contents) => {
        if (
          pending ||
          browser.isDestroyed() ||
          contents !== browser.webContents ||
          !forgeURL(item.getURL())
        ) {
          event.preventDefault();
          return;
        }
        const name = item.getFilename();
        try {
          checkName(name, a.kind);
        } catch (e) {
          event.preventDefault();
          reject(e);
          return;
        }
        const size = item.getTotalBytes();
        if (
          size > 268435456 ||
          dialog.showMessageBoxSync(browser, {
            type: "question",
            message:
              (en ? "Install in this profile?" : "Установить в этот профиль?") +
              "\n" +
              name,
            detail: en
              ? "Check game version, loader and dependencies."
              : "Проверьте версию игры, загрузчик и зависимости.",
            buttons: en ? ["Install", "Cancel"] : ["Установить", "Отмена"],
            cancelId: 1,
          }) !== 0
        ) {
          event.preventDefault();
          return;
        }
        pending = true;
        const part = join(temp, "pending");
        item.setSavePath(part);
        const send = meter(report, "download");
        const host = new URL(item.getURL()).hostname;
        browser.hide();
        item.on("updated", () => {
          if (item.getReceivedBytes() > 268435456) item.cancel();
          else send(item.getReceivedBytes(), size, host);
        });
        item.once("done", (_, status) => {
          if (status !== "completed") {
            reject(Error("CurseForge: " + status));
            return;
          }
          const id =
            "curseforge:web-" + createHash("sha256").update(name).digest("hex");
          commitFile(root, a.kind, part, name, id).then(resolve, reject);
        });
      });
      browser.loadURL(url).catch(reject);
    });
  } finally {
    if (!browser.isDestroyed()) browser.destroy();
    ses.removeAllListeners("will-download");
    await rm(temp, { recursive: true, force: true });
  }
}
