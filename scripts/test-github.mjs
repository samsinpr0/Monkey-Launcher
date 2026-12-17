import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(), "monkey-github-"));
const req = createRequire(import.meta.url),
  real = globalThis.fetch;
const ua = "Monkey-Launcher/" + req("../package.json").version;
try {
  buildSync({
    entryPoints: [
      "electron/launcher/sources.ts",
      "electron/launcher/updater.ts",
      "electron/launcher/self-update.ts",
      "src/config/launcher.config.ts",
    ],
    outdir: dir,
    entryNames: "[name]",
    outExtension: { ".js": ".cjs" },
    platform: "node",
    bundle: true,
  });
  const { githubFetch, restoreSource, downloadURL } = req(
    join(dir, "sources.cjs"),
  );
  const { checkLauncher } = req(join(dir, "self-update.cjs"));
  const { check } = req(join(dir, "updater.cjs"));
  const { launcherManifestUrl, manifestUrl } = req(
    join(dir, "launcher.config.cjs"),
  );
  assert.equal(restoreSource({ source: "retired" }).source, "default");
  assert.equal(restoreSource({ source: "off" }).source, "off");
  assert.throws(() => downloadURL("https://github.com.example.org/x"));
  let count = 0;
  globalThis.fetch = async (url, opts) => {
    assert.equal(new Headers(opts.headers).get("User-Agent"), ua);
    assert.equal(opts.redirect, "manual");
    count++;
    if (process.argv.includes("--live")) {
      const res = await real(url, opts);
      console.log(new URL(url).host, res.status, ua);
      return res;
    }
    if (count === 1)
      return Response.redirect(
        "https://release-assets.githubusercontent.com/file",
        302,
      );
    return new Response("OK");
  };
  if (process.argv.includes("--live")) {
    const pack = await check(manifestUrl),
      release = await checkLauncher(launcherManifestUrl, "0.0.0");
    console.log(pack.packVersion, pack.files.length, release.version);
    for (const url of [pack.files[0].url, release.url]) {
      const r = await githubFetch(url, AbortSignal.timeout(30000));
      assert(r.ok);
      await r.body.cancel();
    }
  } else {
    await githubFetch(launcherManifestUrl, AbortSignal.timeout(3000));
    assert.equal(count, 2);
  }
  console.log("OK", count, "requests", ua);
} finally {
  globalThis.fetch = real;
  rmSync(dir, { recursive: true, force: true });
}
