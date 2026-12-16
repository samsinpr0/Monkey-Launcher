import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const archive =
  "node_modules/@deepailab/ffmpeg-win32-x64/ffmpeg-9.1.0-win32-x64.tar.zst";
const hash = "a275bd4a0e79e98acba9e096fce6d5cd852c56276e46d0c88dad345ed35bcf97";
const files = [
  "ffmpeg.exe",
  "NOTICE.txt",
  "LICENSE.txt",
  "BUILD-INFO.txt",
  "build-ffmpeg-cross.sh",
];
const dest = "build/media";
const stamp = join(dest, ".version");
if (
  !files.every((f) => existsSync(join(dest, f))) ||
  !existsSync(stamp) ||
  readFileSync(stamp, "utf8") !== hash
) {
  const bytes = readFileSync(archive);
  if (createHash("sha256").update(bytes).digest("hex") !== hash)
    throw Error("FFmpeg checksum mismatch");
  const tmp = mkdtempSync(join(tmpdir(), "monkey-media-"));
  try {
    mkdirSync(dest, { recursive: true });
    const tar = join(tmp, "media.tar");
    writeFileSync(tar, zstdDecompressSync(bytes));
    execFileSync("tar.exe", ["-xf", tar, "-C", dest, ...files], {
      windowsHide: true,
    });
    writeFileSync(stamp, hash);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
