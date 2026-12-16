import "./prepare-java.mjs";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "Monkey Java тест "));
try {
  const outfile = join(root, "runtime.cjs");
  buildSync({
    entryPoints: ["electron/launcher/runtime.ts"],
    bundle: true,
    platform: "node",
    outfile,
  });
  const {
    executablePath,
    findJava,
    managedExe,
    versionOf,
    ensureJava,
    installJava21,
  } = createRequire(import.meta.url)(outfile);
  const archive = resolve(process.argv[2] || "build/java/temurin-21.zip");
  const empty = async () => [],
    noop = () => {};
  const system = await findJava(root, "", 21);
  if (system) {
    assert.equal(
      await ensureJava(root, "missing.zip", "", 21, true, noop),
      system,
    );
    assert(!existsSync(managedExe(root)));
    console.log("System Java reused", system);
  }
  const invalid = join(root, "corrupt.zip");
  writeFileSync(invalid, "invalid");
  await assert.rejects(installJava21(root, invalid, noop), /SHA-256/);
  assert(!existsSync(managedExe(root)));
  const stages = [];
  const java = await ensureJava(
    root,
    archive,
    join(root, "missing", "java.exe"),
    21,
    true,
    (e) => {
      stages.push(e.stage);
      if (e.log) console.log(e.log);
    },
    empty,
  );
  assert.equal(java, managedExe(root));
  assert.equal(await versionOf(java, true), 21);
  assert(stages.includes("javaInstall"));
  assert.equal(
    await ensureJava(root, invalid, "", 21, true, noop, empty),
    java,
  );
  assert.equal(
    await ensureJava(root, invalid, java, 17, true, noop, empty),
    java,
  );
  execFileSync(await executablePath(java), ["-version"], {
    windowsHide: true,
    stdio: "inherit",
  });
  console.log(
    "OK • missing Java, SHA-256 rejection, offline install, repeat launch and manual path",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
