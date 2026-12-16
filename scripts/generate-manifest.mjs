import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
const root = resolve(process.argv[3] || "resources/bundled-pack");
const meta = JSON.parse(await readFile(join(root, "pack.json"), "utf8"));
const base = process.argv[2] || process.env.PACK_BASE_URL || meta.baseUrl;
if (!base || new URL(base).protocol !== "https:")
  throw Error(
    "Укажите HTTPS URL каталога файлов: npm run pack:manifest -- https://host/pack/1.0.1/",
  );
const files = [];
async function scan(dir) {
  for (const item of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = dir + "/" + item.name;
    if (item.isSymbolicLink()) throw Error(path);
    if (item.isDirectory()) {
      await scan(path);
      continue;
    }
    if (!item.isFile() || path.endsWith(".disabled")) continue;
    const file = join(root, path),
      hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    files.push({
      path,
      url:
        base.replace(/\/+$/, "") +
        "/" +
        path.split("/").map(encodeURIComponent).join("/"),
      sha256: hash.digest("hex"),
      size: (await stat(file)).size,
    });
  }
}
await scan("mods");
await scan("config");
const { packVersion, minecraftVersion, loader, loaderVersion, changelog } =
  meta;
await writeFile(
  process.env.MONKEY_PACK_OUTPUT || join(root, "modpack-manifest.json"),
  JSON.stringify(
    { packVersion, minecraftVersion, loader, loaderVersion, changelog, files },
    null,
    2,
  ) + "\n",
);
console.log(
  process.env.MONKEY_PACK_OUTPUT || root + "/modpack-manifest.json",
  files.length,
);
