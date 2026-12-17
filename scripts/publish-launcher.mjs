import { execFileSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash, verify } from "node:crypto";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";

const json = async (p) => JSON.parse(await readFile(p, "utf8"));
const { version } = await json("package.json");
assert.match(version, /^\d+\.\d+\.\d+$/);
const tag = "v" + version,
  repo = "samsinpr0/Monkey-Pack";
const folder = resolve("release/github", tag);
const manifest = join(folder, "launcher-manifest.json");
const { release: r, signature } = await json(manifest);
const { publicKey } = await json("src/config/launcher-public.json");
assert(
  verify(
    null,
    Buffer.from(JSON.stringify(r)),
    publicKey,
    Buffer.from(signature, "base64"),
  ),
  "Bad signature",
);
const name = "Monkey-Launcher-Setup-" + version + ".exe";
const exe = join(folder, name);
assert.equal(r.version, version);
assert.equal(
  r.url,
  "https://github.com/" + repo + "/releases/download/" + tag + "/" + name,
);
assert.equal((await stat(exe)).size, r.size);
const hash = createHash("sha256");
for await (const chunk of createReadStream(exe)) hash.update(chunk);
assert.equal(hash.digest("hex"), r.sha256);
console.log("OK: signature, version, size, SHA-256", tag);
if (process.argv[2] === "--publish") {
  const gh = (await import("node:fs")).existsSync(".tools/gh-cli/bin/gh.exe")
    ? resolve(".tools/gh-cli/bin/gh.exe")
    : "gh";
  const account = execFileSync(gh, ["api", "user", "--jq", ".login"], {
    encoding: "utf8",
  }).trim();
  assert.equal(account, "samsinpr0", "Wrong GitHub account");
  execFileSync(
    gh,
    [
      "release",
      "create",
      tag,
      "--repo",
      repo,
      "--latest",
      "--target",
      "main",
      "--title",
      "Monkey Launcher " + version,
      "--notes",
      r.changelog,
      exe,
      manifest,
    ],
    { stdio: "inherit" },
  );
}
