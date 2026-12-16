import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";
import { mkdtempSync, rmSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "monkey-drive-"));
const originalFetch = globalThis.fetch;
try {
  buildSync({
    entryPoints: [
      "electron/launcher/sources.ts",
      "electron/launcher/updater.ts",
    ],
    bundle: true,
    platform: "node",
    outdir: root,
    outExtension: { ".js": ".cjs" },
  });
  const require = createRequire(import.meta.url);
  const { updateURL, driveDownload } = require(join(root, "sources.cjs"));
  const { check, apply } = require(join(root, "updater.cjs"));
  const id = "Example_File_ID_1234567890",
    link = "https://drive.google.com/file/d/" + id + "/view?resourcekey=abc";
  const updates = {
    source: "drive",
    drive: link,
    https: "https://example.org/manifest.json",
  };
  const address = updateURL({ updates, lang: "ru" });
  assert.equal(
    address,
    "https://drive.usercontent.google.com/download?id=" +
      id +
      "&export=download&resourcekey=abc",
  );
  assert.equal(updateURL({ updates: { ...updates, source: "off" } }), "");
  assert.equal(
    updateURL({ updates: { ...updates, source: "https" } }),
    updates.https,
  );
  assert.equal(
    driveDownload(id),
    driveDownload("https://drive.google.com/open?id=" + id),
  );
  for (const bad of [
    "http://drive.google.com/open?id=" + id,
    "https://drive.google.com/drive/folders/" + id,
    "https://notdrive.google.com/file/d/" + id + "/view",
  ])
    assert.throws(() => driveDownload(bad));
  const pack = JSON.parse(
    readFileSync("resources/bundled-pack/pack.json", "utf8"),
  );
  let body = "",
    writes = 0;
  const iterator = (items) => ({
    hasNext: () => !!items.length,
    next: () => items.shift(),
  });
  const manifest = {
    getUrl: () => link,
    setContent: (s) => {
      body = s;
      writes++;
      return manifest;
    },
  };
  const folder = {
    getFilesByName: () => iterator(body ? [manifest] : []),
    createFile: (_, s) => manifest.setContent(s),
  };
  const release = {
    getFilesByName: () =>
      iterator([
        { getBlob: () => ({ getDataAsString: () => JSON.stringify(pack) }) },
      ]),
    getFoldersByName: (n) => iterator([{ getId: () => n }]),
  };
  const files = {
    mods: [
      {
        name: "new.jar",
        webContentLink:
          "https://drive.google.com/uc?id=ExampleMod12345&export=download",
        size: "3",
        sha256Checksum: createHash("sha256").update("mod").digest("hex"),
      },
    ],
    config: [],
  };
  const ctx = {
    DriveApp: {
      getFolderById: (id) => (id.includes("RELEASE") ? release : folder),
    },
    Drive: { Files: { list: ({ q }) => ({ files: files[q.split("'")[1]] }) } },
    console: { log: () => {} },
  };
  runInNewContext(
    readFileSync("scripts/google-drive-manifest.gs", "utf8") +
      ";publishMonkeyPack();publishMonkeyPack()",
    ctx,
  );
  assert.equal(writes, 2);
  const response = (url, value, type) => {
    const r = new Response(value, { headers: { "Content-Type": type } });
    Object.defineProperty(r, "url", { value: url });
    return r;
  };
  globalThis.fetch = async (url) => {
    if (url === address) return response(url, body, "application/json");
    assert.equal(
      url,
      "https://drive.usercontent.google.com/download?id=ExampleMod12345&export=download",
    );
    return response(url, "mod", "application/octet-stream");
  };
  const m = await check(address);
  const profile = join(root, "instance");
  mkdirSync(profile);
  await apply(profile, m, () => {});
  assert.equal(readFileSync(join(profile, "mods", "new.jar"), "utf8"), "mod");
  globalThis.fetch = async (url) =>
    response(url, "<html>Login</html>", "text/html");
  await assert.rejects(check(address), /страница сайта/);
  console.log(
    "OK • Drive URL, shared keys, script, manifest, mod hash, private HTML, off and HTTPS",
  );
} finally {
  globalThis.fetch = originalFetch;
  rmSync(root, { recursive: true, force: true });
}
