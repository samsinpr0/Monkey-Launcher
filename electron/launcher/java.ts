import { launch } from "@xmcl/core";
import { executablePath, ensureJava, requiredJava } from "./runtime";
import { createHash } from "node:crypto";
import { freemem, totalmem } from "node:os";
import { join } from "node:path";
import { prepare } from "./mojang";
import type { Settings, Profile, EventData } from "../../src/types";
export const ram = () => Math.floor(totalmem() / 1048576);
export const free = () => Math.floor(freemem() / 1048576);
function uuid(nick: string) {
  const b = createHash("md5")
    .update("OfflinePlayer:" + nick)
    .digest();
  b[6] = (b[6] & 15) | 48;
  b[8] = (b[8] & 63) | 128;
  return b.toString("hex");
}
export async function play(
  root: string,
  archive: string,
  folder: string,
  p: Profile,
  s: Settings,
  emit: (e: EventData) => void,
) {
  const en = s.lang === "en";
  if (s.min > free() || s.max > ram())
    throw Error(en ? "Insufficient RAM" : "Недостаточно оперативной памяти");
  const selected = await ensureJava(
    root,
    archive,
    s.java,
    requiredJava(p.minecraftVersion),
    en,
    emit,
  );
  const java = await executablePath(selected);
  const version = await prepare(
    join(root, "runtime"),
    p,
    java,
    (log) => emit({ log }),
    (stage, progress, transfer) => emit({ stage, progress, transfer }),
  );
  emit({ stage: "launch", progress: 0 });
  const child = await launch({
    gamePath: folder,
    resourcePath: join(root, "runtime"),
    javaPath: java,
    version,
    gameProfile: { id: uuid(s.nick), name: s.nick },
    accessToken: "0",
    userType: "legacy",
    minMemory: s.min,
    maxMemory: s.max,
    resolution: { width: s.width, height: s.height },
    extraJVMArgs: s.args
      .match(/(?:[^\s"]+|"[^"]*")+/g)
      ?.map((x) => x.replaceAll('"', "")),
    extraExecOption: { windowsHide: true },
  });
  child.stdout?.on("data", (b) => emit({ log: String(b) }));
  child.stderr?.on("data", (b) => emit({ log: String(b) }));
  return child;
}
