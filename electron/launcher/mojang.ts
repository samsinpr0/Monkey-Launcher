import {
  getVersionList,
  installVersionTask,
  installLibrariesTask,
  installAssetsTask,
  installForgeTask,
  installNeoForgedTask,
} from "@xmcl/installer";
import { track, type Report } from "./progress";
import { Version, type ResolvedVersion } from "@xmcl/core";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { save, json, validGame } from "./updater";
import type { Game } from "../../src/types";
export async function prepare(
  root: string,
  p: Game,
  java: string,
  log: (msg: string) => void,
  report: Report = () => {},
) {
  if (!validGame(p)) throw Error("Invalid version");
  await mkdir(root, { recursive: true });
  const { minecraftVersion: mc, loader, loaderVersion: v } = p;
  const marker = join(root, [mc, loader, v].join("-") + ".ready.json");
  if (existsSync(marker))
    return Version.parse(root, await json<string>(marker));
  log("Mojang • Minecraft " + mc);
  report("minecraft", 0);
  const meta = (await getVersionList()).versions.find(
    (x) => x.id === mc && x.type === "release",
  );
  if (!meta) throw Error("Minecraft " + mc + " ?");
  const options = {
    assetsDownloadConcurrency: 8,
    librariesDownloadConcurrency: 6,
  };
  const base = async () => {
    const version = await track<ResolvedVersion>(
      installVersionTask(meta, root),
      "minecraft",
      report,
      log,
    );
    await track(installLibrariesTask(version, options), "libs", report, log);
    await track(installAssetsTask(version, options), "assets", report, log);
  };
  try {
    await base();
  } catch {
    log("Mojang • Retry");
    await base();
  }
  let id = mc;
  log(loader + " " + v);
  if (loader !== "Vanilla") report(loader, 0);
  if (loader === "Fabric") {
    const res = await fetch(
      "https://meta.fabricmc.net/v2/versions/loader/" +
        mc +
        "/" +
        v +
        "/profile/json",
      { signal: AbortSignal.timeout(20000) },
    );
    if (!res.ok) throw Error("Fabric HTTP " + res.status);
    const profile = (await res.json()) as { id: string };
    id = mc + "-fabric-" + v;
    profile.id = id;
    const dir = join(root, "versions", id);
    await mkdir(dir, { recursive: true });
    await save(join(dir, id + ".json"), profile);
  }
  if (loader === "Forge")
    id = await track<string>(
      installForgeTask({ mcversion: mc, version: v }, root, { java }),
      loader,
      report,
      log,
    );
  if (loader === "NeoForge")
    id = await track<string>(
      installNeoForgedTask("neoforge", v, root, { java }),
      loader,
      report,
      log,
    );
  const resolved = await Version.parse(root, id);
  if (loader !== "Vanilla")
    await track(installLibrariesTask(resolved, options), "libs", report, log);
  await save(marker, id);
  return resolved;
}
