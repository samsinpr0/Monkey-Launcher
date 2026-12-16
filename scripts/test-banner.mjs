import "./prepare-media.mjs";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

const exe = resolve(process.argv[2] || "build/media/ffmpeg.exe");
const temp = mkdtempSync(join(tmpdir(), "monkey-loop-"));
try {
  const out = join(temp, "banner.cjs");
  buildSync({
    entryPoints: ["electron/banner.ts"],
    platform: "node",
    bundle: true,
    outfile: out,
  });
  const { encodeBanner } = createRequire(import.meta.url)(out);
  for (const [ext, seconds, args] of [
    ["webm", 12, ["-c:v", "libvpx", "-deadline", "realtime"]],
    [
      "mp4",
      2,
      ["-f", "lavfi", "-i", "sine=duration=2", "-c:v", "mpeg4", "-c:a", "aac"],
    ],
    ["gif", 1.2, ["-loop", "-1"]],
  ]) {
    const input = join(temp, "образец 1." + ext);
    execFileSync(
      exe,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=320x180:rate=15:duration=" + seconds,
        ...args,
        input,
      ],
      { windowsHide: true },
    );
    const result = await encodeBanner(exe, input, temp);
    assert(result.poster.startsWith("data:image/jpeg;base64,/9j/"));
    const clip = join(temp, ext + "-output.webm");
    writeFileSync(clip, Buffer.from(result.video.split(",")[1], "base64"));
    const report = spawnSync(
      exe,
      ["-hide_banner", "-i", clip, "-f", "null", "-"],
      { windowsHide: true, encoding: "utf8" },
    );
    assert.equal(report.status, 0);
    assert.match(report.stderr, /Video: vp8/);
    assert.doesNotMatch(report.stderr, /Audio:/);
    const duration = Number(
      report.stderr.match(/Duration: 00:00:([\d.]+)/)?.[1],
    );
    assert.equal(duration, Math.min(10, seconds));
    console.log(ext, duration, "s, silent");
  }
  const corrupt = join(temp, "corrupt.gif");
  writeFileSync(corrupt, "invalid data");
  await assert.rejects(encodeBanner(exe, corrupt, temp));
  assert(!readdirSync(temp).some((x) => x.startsWith(".encode-")));
  console.log("Invalid media rejected, temporary files cleaned");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
