import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, mkdir, rm, readdir, rename } from "node:fs/promises";
const base = await mkdtemp(join(tmpdir(), "monkey-catalog-"));
const original = globalThis.fetch;
try {
  const root = join(base, "game");
  for (const k of ["mods", "shaderpacks", "config"])
    await mkdir(join(root, k), { recursive: true });
  buildSync({
    entryPoints: [
      "electron/launcher/catalog.ts",
      "electron/launcher/updater.ts",
    ],
    outdir: base,
    outExtension: { ".js": ".cjs" },
    platform: "node",
    bundle: true,
  });
  const req = createRequire(import.meta.url);
  const { search, install, checkName, catalogFiles, forgeURL } = req(
    join(base, "catalog.cjs"),
  );
  const { apply } = req(join(base, "updater.cjs"));
  const p = {
    id: "demo",
    name: "demo",
    loader: "NeoForge",
    loaderVersion: "21.1.267",
    minecraftVersion: "1.21.1",
  };
  const bytes = Buffer.concat([Buffer.from([80, 75, 3, 4]), Buffer.alloc(50)]);
  const sha = createHash("sha1").update(bytes).digest("hex");
  let corrupt = true;
  globalThis.fetch = async (url, init) => {
    const u = new URL(url);
    if (u.hostname === "edge.forgecdn.net") {
      assert(!init.headers["x-api-key"]);
      return new Response(corrupt ? Buffer.alloc(bytes.length) : bytes);
    }
    assert.equal(u.hostname, "api.curseforge.com");
    assert.equal(init.headers["x-api-key"], "test-key");
    if (u.pathname.endsWith("/categories"))
      return Response.json({ data: [{ id: 6552, slug: "shaders" }] });
    assert.equal(u.searchParams.get("gameVersion"), "1.21.1");
    const mod = u.searchParams.has("modLoaderType");
    if (mod) assert.equal(u.searchParams.get("modLoaderType"), "6");
    if (u.pathname.endsWith("/search")) {
      assert.equal(u.searchParams.get("classId"), mod ? "6" : "6552");
      return Response.json({
        data: [
          {
            id: mod ? 101 : 102,
            name: "test",
            slug: "demo",
            summary: "sample",
            downloadCount: 123,
          },
        ],
      });
    }
    return Response.json({
      data: [
        { gameVersions: ["1.20.1", "Forge"], releaseType: 1 },
        {
          gameVersions: ["1.21.1", "NeoForge"],
          releaseType: 1,
          fileName: mod ? "example.jar" : "example.zip",
          fileLength: bytes.length,
          hashes: [{ algo: 1, value: sha }],
          downloadUrl: "https://edge.forgecdn.net/test",
        },
      ],
    });
  };
  for (const file of [
    "../evil.jar",
    "con.jar",
    "folder\\x.jar",
    "a.jar:evil",
    "x.exe",
  ])
    assert.throws(() => checkName(file, "mods"));
  assert(!forgeURL("https://edge.forgecdn.net.example.org/mod.jar"));
  for (const kind of ["mods", "shaderpacks"]) {
    const a = {
      profile: p.id,
      provider: "curseforge",
      kind,
      page: 0,
      query: "sample",
    };
    const [x] = await search(p, a, "test-key");
    const arg = { ...a, id: x.id };
    const run = () => install(root, p, arg, "test-key", () => {});
    await assert.rejects(
      install(root, { ...p, id: "other" }, arg, "test-key", () => {}),
    );
    corrupt = true;
    await assert.rejects(run(), /Checksum/);
    assert.deepEqual(await readdir(join(root, kind)), []);
    corrupt = false;
    await run();
    await assert.rejects(run(), /Already/);
  }
  await rename(
    join(root, "mods/example.jar"),
    join(root, "mods/example.jar.disabled"),
  );
  const keep = Object.values(await catalogFiles(root));
  assert.equal(keep.length, 2);
  await apply(
    root,
    { ...p, packVersion: "3.0.0", files: [], changelog: [] },
    () => {},
    false,
    undefined,
    keep,
  );
  assert.deepEqual(await readdir(join(root, "mods")), ["example.jar.disabled"]);
  assert.deepEqual(await readdir(join(root, "shaderpacks")), ["example.zip"]);
  console.log(
    "OK: mocked CurseForge mods and shaders, filters, integrity, duplicate, profile, preservation",
  );
} finally {
  globalThis.fetch = original;
  await rm(base, { recursive: true, force: true });
}
