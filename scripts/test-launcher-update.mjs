import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { buildSync } from "esbuild";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const dir = mkdtempSync(join(tmpdir(), "launcher-update-test-"));
const originalFetch = globalThis.fetch;
try {
  const bytes = Buffer.from("test installer bytes");
  const release = {
    appId: "team.monkey.launcher",
    platform: "win32-x64",
    version: "1.5.0",
    url: "https://github.com/update.exe",
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    changelog: "Test",
  };
  const keys = generateKeyPairSync("ed25519");
  const publicKey = keys.publicKey.export({ format: "pem", type: "spki" });
  const signature = sign(
    null,
    Buffer.from(JSON.stringify(release)),
    keys.privateKey,
  ).toString("base64");
  const outfile = join(dir, "test.cjs");
  buildSync({
    entryPoints: ["electron/launcher/self-update.ts"],
    bundle: true,
    platform: "node",
    outfile,
  });
  const { verifyRelease, stageInstaller, launcherURL } = createRequire(
    import.meta.url,
  )(outfile);
  assert.deepEqual(verifyRelease({ release, signature }, publicKey), release);
  assert.throws(() => verifyRelease({ release, signature }));
  assert.throws(() =>
    verifyRelease(
      { release: { ...release, url: "https://example.com/other" }, signature },
      publicKey,
    ),
  );
  const settings = {
    lang: "ru",
    updates: { source: "off", https: "" },
    launcherUpdates: {
      source: "https",
      https: "https://github.com/test/manifest.json",
    },
  };
  assert.equal(launcherURL(settings), settings.launcherUpdates.https);
  settings.launcherUpdates.source = "off";
  assert.equal(launcherURL(settings), "");
  const local = join(dir, "source.exe");
  writeFileSync(local, bytes);
  let downloaded = bytes;
  globalThis.fetch = async (url, options) => {
    assert.match(options.headers["User-Agent"], /^Monkey-Launcher\//);
    assert.equal(url, release.url);
    const res = new Response(downloaded);
    Object.defineProperty(res, "url", { value: url });
    return res;
  };
  for (const file of [undefined, local]) {
    let progress = 0;
    const result = await stageInstaller(
      dir,
      release,
      file,
      (n) => (progress = n),
      new AbortController().signal,
    );
    assert.equal(progress, 100);
    assert.deepEqual(readFileSync(result.exe), bytes);
    rmSync(result.temp, { recursive: true, force: true });
  }
  downloaded = Buffer.alloc(bytes.length, 1);
  await assert.rejects(
    stageInstaller(
      dir,
      release,
      undefined,
      () => {},
      new AbortController().signal,
    ),
    /SHA-256/,
  );
  downloaded = Buffer.alloc(bytes.length + 1);
  await assert.rejects(
    stageInstaller(
      dir,
      release,
      undefined,
      () => {},
      new AbortController().signal,
    ),
    /Размер/,
  );
  await assert.rejects(
    stageInstaller(dir, release, local, () => {}, AbortSignal.abort()),
  );
  assert(!readdirSync(dir).some((x) => x.startsWith("MonkeyLauncher-")));
  console.log(
    "OK • signatures, altered URL, separate feeds, local and remote, size, hash, cancellation",
  );
} finally {
  globalThis.fetch = originalFetch;
  rmSync(dir, { recursive: true, force: true });
}
