import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const sandbox = mkdtempSync(join(tmpdir(), "monkey-test-"));
const root = join(sandbox, "instance");
const path = (f) => join(root, f);
const put = (f, value) => writeFileSync(path(f), value);
const get = (f) => readFileSync(path(f), "utf8");
const file = (path, value) => ({
  path,
  size: Buffer.byteLength(value),
  sha256: createHash("sha256").update(value).digest("hex"),
  url: "https://raw.githubusercontent.com/" + path,
});
const originalFetch = globalThis.fetch;
try {
  const outfile = join(sandbox, "updater.cjs");
  buildSync({
    entryPoints: ["electron/launcher/updater.ts"],
    bundle: true,
    platform: "node",
    outfile,
  });
  const { apply, newer, validate } = createRequire(import.meta.url)(outfile);
  assert(newer("1.10.0", "1.9.9"));
  assert(!newer("1.0.0", "1.0.0"));
  for (const dir of ["mods", "config", "saves", "screenshots"])
    mkdirSync(path(dir), { recursive: true });
  const personal = [
    "saves/world",
    "screenshots/image.png",
    "options.txt",
    "servers.dat",
  ];
  for (const f of personal) put(f, "keep");
  put("mods/a.jar.disabled", "old");
  put("mods/old.jar", "old");
  put("config/c.json", "unchanged");
  put("pack.json", "old");
  const m = {
    packVersion: "1.0.1",
    minecraftVersion: "1.21.1",
    loader: "NeoForge",
    loaderVersion: "21.1.267",
    changelog: [],
    files: [
      file("mods/a.jar", "new"),
      file("config/c.json", "unchanged"),
      file("mods/b.jar", "new"),
    ],
  };
  for (const f of [
    "mods/../options.txt",
    "config/../../x",
    "mods/x:ads",
    "saves/world",
    "mods/CON.jar",
    "mods/..\\test",
    "screenshots/test",
  ])
    assert.throws(() => validate({ ...m, files: [file(f, "x")] }));
  let calls = 0,
    broken = true;
  globalThis.fetch = async (url, options) => {
    assert.match(options.headers["User-Agent"], /^Monkey-Launcher\//);
    calls++;
    const res = new Response(broken && url.endsWith("b.jar") ? "bad" : "new");
    Object.defineProperty(res, "url", { value: url });
    return res;
  };
  await assert.rejects(
    apply(root, m, () => {}),
    /SHA-256/,
  );
  assert.equal(get("mods/a.jar.disabled"), "old");
  assert.equal(get("pack.json"), "old");
  assert.equal(get("mods/old.jar"), "old");
  broken = false;
  calls = 0;
  const events = [];
  await apply(root, m, (stage, pct, detail) => {
    if (stage === "download") events.push({ pct, ...detail });
  });
  assert.equal(events[0].pct, 0);
  assert.equal(events.at(-1).pct, 100);
  assert.equal(events.at(-1).done, 6);
  assert.equal(events.at(-1).total, 6);
  assert.equal(events.at(-1).seconds, 0);
  assert.equal(events.at(-1).source, "raw.githubusercontent.com");
  assert.equal(calls, 2);
  assert.equal(get("mods/a.jar.disabled"), "new");
  assert.equal(get("mods/b.jar"), "new");
  assert(!existsSync(path("mods/old.jar")));
  assert.equal(JSON.parse(get("pack.json")).packVersion, "1.0.1");
  put("config/custom.cfg", "user");
  await apply(root, m, () => {}, true);
  assert.equal(get("mods/a.jar"), "new");
  assert(!existsSync(path("mods/a.jar.disabled")));
  assert(!existsSync(path("config/custom.cfg")));
  for (const f of personal) assert.equal(get(f), "keep");
  console.log(
    "OK • versions, paths, SHA-256, staging, delta, disabled, reset, personal data",
  );
} finally {
  globalThis.fetch = originalFetch;
  rmSync(sandbox, { recursive: true, force: true });
}
