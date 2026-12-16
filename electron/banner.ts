import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join, extname } from "node:path";

export type Loop = { poster: string; video: string };
export async function encodeBanner(
  exe: string,
  source: string,
  dir: string,
): Promise<Loop> {
  const temp = await mkdtemp(join(dir, ".encode-"));
  try {
    const clip = join(temp, "loop.webm"),
      poster = join(temp, "poster.jpg");
    const ext = extname(source).toLowerCase();
    const format =
      ext === ".gif" ? "gif" : ext === ".webm" ? "matroska" : "mov";
    const options = { timeout: 90000, windowsHide: true, maxBuffer: 65536 };
    // Force a local container demuxer. Never interpret an input as a playlist.
    const base = [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-xerror",
      "-protocol_whitelist",
      "file",
    ];
    await promisify(execFile)(
      exe,
      [
        ...base,
        "-f",
        format,
        ...(format === "gif" ? ["-ignore_loop", "1"] : []),
        "-threads",
        "3",
        "-i",
        source,
        "-map",
        "0:v:0",
        "-an",
        "-sn",
        "-dn",
        "-map_metadata",
        "-1",
        "-vf",
        "setpts=PTS-STARTPTS,fps=25,scale=w='min(1440,iw)':h='min(900,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
        "-t",
        "10",
        "-frames:v",
        "250",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libvpx",
        "-threads",
        "4",
        "-deadline",
        "good",
        "-cpu-used",
        "5",
        "-b:v",
        "2400k",
        "-crf",
        "13",
        clip,
      ],
      options,
    );
    if ((await stat(clip)).size > 8 * 1024 * 1024)
      throw Error("Encoded banner too large");
    await promisify(execFile)(
      exe,
      [...base, "-i", clip, "-frames:v", "1", "-q:v", "3", poster],
      options,
    );
    return {
      poster:
        "data:image/jpeg;base64," + (await readFile(poster)).toString("base64"),
      video:
        "data:video/webm;base64," + (await readFile(clip)).toString("base64"),
    };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
