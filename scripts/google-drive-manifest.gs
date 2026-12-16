// Paste into a standalone Apps Script project and add the Drive API v3 service.
// A release folder contains pack.json, mods/ and config/. Keep the manifest ID
// stable by using the same output folder for every release.
function publishMonkeyPack() {
  const releaseId = "REPLACE_RELEASE_FOLDER_ID";
  const outputId = "REPLACE_OUTPUT_FOLDER_ID";
  const release = DriveApp.getFolderById(releaseId);
  const output = DriveApp.getFolderById(outputId);
  function one(iterator, name) {
    if (!iterator.hasNext()) throw Error("Missing: " + name);
    const first = iterator.next();
    if (iterator.hasNext()) throw Error("Duplicate: " + name);
    return first;
  }
  const meta = JSON.parse(
    one(release.getFilesByName("pack.json"), "pack.json")
      .getBlob()
      .getDataAsString("UTF-8"),
  );
  if (
    !/^\d+\.\d+\.\d+$/.test(meta.packVersion) ||
    !meta.minecraftVersion ||
    !meta.loader ||
    !meta.loaderVersion ||
    !meta.changelog
  )
    throw Error("Check pack.json");
  const files = [],
    seen = new Set();
  function scan(parent, prefix) {
    let pageToken;
    do {
      const page = Drive.Files.list({
        q: "'" + parent + "' in parents and trashed = false",
        fields:
          "nextPageToken,files(id,name,mimeType,webContentLink,sha256Checksum,size)",
        pageSize: 1000,
        pageToken: pageToken,
      });
      for (const f of page.files || []) {
        if (f.name.endsWith(".disabled")) continue;
        if (/[\\/:*?"<>|]|[. ]$/.test(f.name))
          throw Error("Invalid name: " + f.name);
        const path = prefix + "/" + f.name,
          key = path.toLowerCase();
        if (seen.has(key)) throw Error("Duplicate: " + path);
        seen.add(key);
        if (f.mimeType === "application/vnd.google-apps.folder") {
          scan(f.id, path);
          continue;
        }
        if (!f.sha256Checksum || !f.webContentLink || f.size == null)
          throw Error("No download link or SHA-256: " + path);
        files.push({
          path: path,
          url: f.webContentLink,
          sha256: f.sha256Checksum.toLowerCase(),
          size: Number(f.size),
        });
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
  }
  for (const name of ["mods", "config"])
    scan(one(release.getFoldersByName(name), name).getId(), name);
  if (!files.some((f) => f.path.startsWith("mods/")))
    throw Error("Empty mods folder");
  files.sort((a, b) => a.path.localeCompare(b.path));
  const body = JSON.stringify(
    {
      packVersion: meta.packVersion,
      minecraftVersion: meta.minecraftVersion,
      loader: meta.loader,
      loaderVersion: meta.loaderVersion,
      changelog: meta.changelog,
      files: files,
    },
    null,
    2,
  );
  const name = "modpack-manifest.json",
    existing = output.getFilesByName(name);
  const manifest = existing.hasNext()
    ? one(existing, name).setContent(body)
    : output.createFile(name, body, "application/json");
  console.log(manifest.getUrl());
}
