import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
const info = JSON.parse(await readFile("src/config/java21.json", "utf8"));
const dir = "build/java",
  dest = join(dir, "temurin-21.zip");
function valid(b) {
  return (
    b.length === info.size &&
    createHash("sha256").update(b).digest("hex") === info.sha256
  );
}
await mkdir(dir, { recursive: true });
if (!valid(await readFile(dest).catch(() => Buffer.alloc(0)))) {
  console.log("Eclipse Temurin JRE", info.release, "Windows x64");
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  const res = await fetch(info.url, {
    headers: { "User-Agent": "Monkey-Launcher/" + version },
    signal: AbortSignal.timeout(180000),
  });
  if (!res.ok || !res.url.startsWith("https://"))
    throw Error("Temurin HTTP " + res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!valid(bytes)) throw Error("Temurin SHA-256 mismatch");
  const tmp = dest + "." + process.pid + ".tmp";
  try {
    await writeFile(tmp, bytes, { flag: "wx" });
    await rename(tmp, dest);
  } finally {
    await rm(tmp, { force: true });
  }
}
console.log("Java 21 SHA-256 OK");
