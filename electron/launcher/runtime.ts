import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import {
  lstat,
  stat,
  readdir,
  mkdir,
  mkdtemp,
  rename,
  rm,
} from "node:fs/promises";
import extract from "extract-zip";
import { copyFile } from "node:fs/promises";
import { join, dirname, basename, isAbsolute } from "node:path";
import info from "../../src/config/java21.json";
import type { EventData } from "../../src/types";

type Emit = (e: EventData) => void;
const exec = promisify(execFile);
const managedHome = (root: string) =>
  join(root, "java", "temurin-" + info.release);
export const managedExe = (root: string) =>
  join(managedHome(root), "bin", "java.exe");
const cached = new Map<string, { stamp: string; major: number }>();
// Some Windows JREs load java.dll via the system ANSI code page.
// Use an NTFS short path only when it refers to the same executable.
export async function executablePath(file: string) {
  if (!/[^\x00-\x7F]/.test(file)) return file;
  try {
    const cmd = join(
      process.env.SystemRoot || "C:/Windows",
      "System32",
      "cmd.exe",
    );
    const result = await exec(
      cmd,
      ["/d", "/u", "/c", "for %a in (java.exe) do @echo %~fsa"],
      {
        cwd: dirname(file),
        windowsHide: true,
        windowsVerbatimArguments: true,
        encoding: "utf16le",
        timeout: 3000,
      },
    );
    const alternate = result.stdout.trim();
    if (!isAbsolute(alternate)) return file;
    const [a, b] = await Promise.all([
      stat(file, { bigint: true }),
      stat(alternate, { bigint: true }),
    ]);
    if (a.dev === b.dev && a.ino === b.ino) return alternate;
  } catch {
    /* Fall back to the original path if short names are disabled. */
  }
  return file;
}
export async function versionOf(file: string, refresh = false) {
  if (!file || !isAbsolute(file) || basename(file).toLowerCase() !== "java.exe")
    return 0;
  try {
    const meta = await stat(file);
    if (!meta.isFile()) return 0;
    const stamp = meta.mtimeMs + ":" + meta.size;
    const prior = cached.get(file);
    if (!refresh && prior?.stamp === stamp) return prior.major;
    const result = await exec(
      await executablePath(file),
      ["-XshowSettings:properties", "-version"],
      {
        windowsHide: true,
        timeout: 6000,
      },
    );
    const text = result.stderr + "\n" + result.stdout;
    const major = Number(
      text.match(/java\.specification\.version\s*=\s*(\d+)/)?.[1],
    );
    if (
      !major ||
      !/(?:sun\.arch\.data\.model\s*=\s*64|os\.arch\s*=\s*(?:amd64|x86_64))\b/i.test(
        text,
      )
    )
      return 0;
    cached.set(file, { stamp, major });
    return major;
  } catch {
    return 0;
  }
}

async function candidates() {
  const folders = [
    process.env.JAVA_HOME && join(process.env.JAVA_HOME, "bin"),
    ...(process.env.PATH || "").split(";"),
  ];
  for (const vendor of [
    "Java",
    "Eclipse Adoptium",
    "Microsoft",
    "Zulu",
    "Amazon Corretto",
    "BellSoft",
  ]) {
    const base = join(process.env.ProgramFiles || "C:/Program Files", vendor);
    for (const item of await readdir(base, { withFileTypes: true }).catch(
      () => [],
    )) {
      if (item.isDirectory()) folders.push(join(base, item.name, "bin"));
    }
  }
  return [
    ...new Set(
      folders
        .filter((p): p is string => !!p)
        .map((p) => p.trim().replace(/^"|"$/g, ""))
        .filter((p) => /^[a-z]:[\\/]/i.test(p))
        .map((p) => join(p, "java.exe")),
    ),
  ];
}
export function requiredJava(mc: string) {
  return Number(mc.split(".")[1]) >= 21 || /^1\.20\.[56]$/.test(mc) ? 21 : 17;
}
export async function findJava(
  root: string,
  manual: string,
  need: number,
  refresh = false,
  search = candidates,
) {
  if (manual && (await versionOf(manual, refresh)) >= need) return manual;
  const local = managedExe(root);
  if (need === 21 && (await versionOf(local, refresh)) === 21) return local;
  let fallback = "";
  for (const file of await search()) {
    const major = await versionOf(file, refresh);
    if (major === need) return file;
    if (need === 17 && major > 17 && (!fallback || major === 21))
      fallback = file;
  }
  if (need === 17 && (await versionOf(local, refresh)) === 21) return local;
  return fallback;
}

export async function installJava21(root: string, archive: string, emit: Emit) {
  const target = managedHome(root),
    base = dirname(target);
  if ((await versionOf(managedExe(root), true)) === 21) return managedExe(root);
  emit({
    stage: "javaVerify",
    progress: 5,
    log: "Java • Eclipse Temurin " + info.release + " • SHA-256",
  });
  await mkdir(base, { recursive: true });
  if ((await lstat(base)).isSymbolicLink())
    throw Error("Invalid Java directory");
  const temp = await mkdtemp(join(base, ".install-"));
  try {
    const zip = join(temp, "temurin.zip");
    await copyFile(archive, zip);
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(zip)) hash.update(chunk);
    if (hash.digest("hex") !== info.sha256)
      throw Error("Java 21: SHA-256 mismatch");
    let count = 0,
      progress = 10;
    emit({ stage: "javaInstall", progress });
    await extract(zip, {
      dir: temp,
      onEntry: (_, z) => {
        const next = 10 + Math.round((++count * 80) / z.entryCount);
        if (next > progress) {
          progress = next;
          emit({ stage: "javaInstall", progress });
        }
      },
    });
    const extracted = join(temp, "jdk-" + info.release + "-jre");
    emit({ stage: "javaVerify", progress: 93 });
    if ((await versionOf(join(extracted, "bin", "java.exe"), true)) !== 21)
      throw Error("Temurin verification failed");
    const backup = target + ".old-" + randomUUID();
    const previous = existsSync(target);
    if (previous) await rename(target, backup);
    try {
      await rename(extracted, target);
    } catch (e) {
      if (previous) await rename(backup, target);
      throw e;
    }
    emit({
      stage: "javaReady",
      progress: 100,
      log: "Java 21 • " + managedExe(root),
    });
    return managedExe(root);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function ensureJava(
  root: string,
  archive: string,
  manual: string,
  need: number,
  en: boolean,
  emit: Emit,
  search = candidates,
) {
  emit({ stage: "javaCheck", progress: 1 });
  const available = await findJava(root, manual, need, true, search);
  if (available) {
    emit({ log: "Java " + (await versionOf(available)) + " • " + available });
    return available;
  }
  try {
    return await installJava21(root, archive, emit);
  } catch (e) {
    emit({ log: "ERROR Java 21 • " + String(e) });
    throw Error(
      en
        ? "Cannot install Java 21. Check disk space, repair the launcher or choose java.exe in Settings."
        : "Не удалось установить Java 21. Проверьте место на диске, переустановите лаунчер или выберите java.exe в настройках.",
    );
  }
}
