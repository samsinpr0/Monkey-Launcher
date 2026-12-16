import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  sign,
} from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

const publicFile = "src/config/launcher-public.json";
const dir = join(process.env.LOCALAPPDATA, "MonkeyLauncherPublisher");
const privateFile = join(dir, "release-private.pem");
const [, , url, ...changes] = process.argv;

if (url === "--init") {
  if (existsSync(publicFile) || existsSync(privateFile))
    throw Error("Пара ключей уже существует. Существующие ключи не изменены.");
  await mkdir(dir, { recursive: true });
  const pair = generateKeyPairSync("ed25519");
  await writeFile(
    privateFile,
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
    { flag: "wx", mode: 0o600 },
  );
  await writeFile(
    publicFile,
    JSON.stringify(
      { publicKey: pair.publicKey.export({ type: "spki", format: "pem" }) },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  console.log("Закрытый ключ издателя хранится в", privateFile);
} else {
  if (
    !url ||
    new URL(url).protocol !== "https:" ||
    new URL(url).username ||
    new URL(url).password ||
    /drive\.google\.com\/.*folders\//.test(url)
  )
    throw Error("Укажите HTTPS-ссылку на файл EXE");
  const key = await readFile(privateFile);
  const { publicKey } = JSON.parse(await readFile(publicFile, "utf8"));
  if (
    createPublicKey(key).export({ format: "pem", type: "spki" }) !== publicKey
  )
    throw Error("Ключ не соответствует лаунчеру");
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version))
    throw Error("Версия должна иметь формат X.Y.Z");
  const exe = resolve("release", "Monkey Launcher Setup " + version + ".exe");
  const size = (await stat(exe)).size;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(exe)) hash.update(chunk);
  const release = {
    appId: "team.monkey.launcher",
    platform: "win32-x64",
    version,
    url,
    size,
    sha256: hash.digest("hex"),
    changelog: changes.join("\n") || "Monkey Launcher " + version,
  };
  if (release.changelog.length > 5000 || url.length > 4096)
    throw Error("Сократите ссылку или описание");
  const signature = sign(
    null,
    Buffer.from(JSON.stringify(release)),
    key,
  ).toString("base64");
  const out =
    process.env.MONKEY_LAUNCHER_OUTPUT ||
    resolve("release", "launcher-manifest.json");
  await writeFile(out, JSON.stringify({ release, signature }, null, 2) + "\n");
  console.log("Манифест подписан:", out);
}
