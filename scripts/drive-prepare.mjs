import {mkdir,readFile,writeFile,copyFile,lstat} from "node:fs/promises";
import {resolve,join,dirname} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const src=resolve("git/Monkey-Pack");
const pack=JSON.parse((await readFile(join(src,"pack.json"),"utf8")).replace(/^\uFEFF/,""));
if(!/^\d+\.\d+\.\d+$/.test(pack.packVersion))throw Error("Invalid packVersion");
const out=resolve("release/Google-Drive","Monkey-Pack-"+pack.packVersion);
await mkdir(out,{recursive:true});
const manifest=join(out,"drive-index.json");
execFileSync(process.execPath,["scripts/generate-manifest.mjs","https://local.invalid/",src],{stdio:"inherit",env:{...process.env,MONKEY_PACK_OUTPUT:manifest}});
const m=JSON.parse(await readFile(manifest));
for(const f of m.files){
 delete f.url;
 const dest=join(out,f.path);
 await mkdir(dirname(dest),{recursive:true});
 await copyFile(join(src,f.path),dest);
 if((await lstat(dest)).size!==f.size||createHash("sha256").update(await readFile(dest)).digest("hex")!==f.sha256)throw Error(f.path);
}
await writeFile(manifest,JSON.stringify(m,null,2));
console.log("OK",m.files.length,out);
