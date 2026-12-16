// Обычный Apps Script. Сервисы добавлять не надо.
function publishMonkeyPack(){
 const name="modpack-manifest.json";
 function unique(it,label){
   if(!it.hasNext())throw Error("Не найдено: "+label);
   const x=it.next();if(it.hasNext())throw Error("Дубликат: "+label);return x;
 }
 const root=unique(DriveApp.getFoldersByName("Monkey Updates"),"Monkey Updates");
 const versions=root.getFolders();let folder,version;
 function newer(a,b){if(!b)return true;const x=a.split("."),y=b.split(".");for(let i=0;i<3;i++){if(+x[i]!==+y[i])return +x[i]>+y[i]}return false}
 while(versions.hasNext()){
 const f=versions.next(),v=f.getName().match(/^Monkey-Pack-(\d+\.\d+\.\d+)$/);
 if(v&&newer(v[1],version)){folder=f;version=v[1]}
 }
 if(!folder)throw Error("Загрузите папку Monkey-Pack-X.Y.Z в Monkey Updates");
 const m=JSON.parse(unique(folder.getFilesByName("drive-index.json"),"drive-index.json").getBlob().getDataAsString("UTF-8"));
 if(m.packVersion!==version||!m.files.length)throw Error("Неверная версия");
 const files=new Map();
 function scan(dir,prefix){
 const it=dir.getFiles();while(it.hasNext()){
 const x=it.next(),path=prefix+x.getName();if(files.has(path))throw Error(path);files.set(path,x);
 }
 const dirs=dir.getFolders();while(dirs.hasNext()){const d=dirs.next();scan(d,prefix+d.getName()+"/")}
 }
 scan(folder,"");
 for(const f of m.files){
 const file=files.get(f.path);if(!file||file.getSize()!==f.size)throw Error("Проверьте загрузку: "+f.path);
 f.url=file.getUrl();
 }
 const old=root.getFilesByName(name),text=JSON.stringify(m);
 const result=old.hasNext()?unique(old,name).setContent(text):root.createFile(name,text,"application/json");
 console.log(result.getUrl());
}
