import sharp from "sharp";
import ico from "png-to-ico";
import { writeFile } from "node:fs/promises";
const icon = sharp("build/launcher-source.png");
await icon
  .clone()
  .resize(512, 512, { fit: "cover", position: "center" })
  .png()
  .toFile("public/icon.png");
const sizes = await Promise.all(
  [256, 128, 64, 48, 32, 24, 16].map((size) =>
    icon
      .clone()
      .resize(size, size, { fit: "cover", position: "center" })
      .png()
      .toBuffer(),
  ),
);
await writeFile("build/icon.ico", await ico(sizes));
