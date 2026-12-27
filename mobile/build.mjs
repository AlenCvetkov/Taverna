// Run with Node 24 after npm ci in mobile/. Only public demo fixtures are bundled.
import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read=p=>readFileSync(p,'utf8');
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE Masa(MasaID INTEGER PRIMARY KEY,Tip,Broj); CREATE TABLE Article(Sifra,Ime,Kategorija,Cena); CREATE TABLE Prostor(id,name); CREATE TABLE PozicijaMasa(tableId,room,x,y,shape,size,seats);');
db.exec(read('src/main/resources/demo-catalog.sql'));
db.exec(read('src/main/resources/demo-floor.sql'));
const seed={
 rooms:db.prepare('select * from Prostor').all(),
 tables:db.prepare("select tableId id, Tip type,Broj number, Tip||Broj label,room,name roomName,x,y,shape,size,seats,'free' status,0 totalMinor,0 isMine from PozicijaMasa join Masa on tableId=MasaID join Prostor on Prostor.id=room").all(),
 products:db.prepare("select rowid id,Sifra code,Ime name,Kategorija category,Cena priceMinor,1 active from Article").all()
};
db.close();
const asset=(file,mime)=>'data:'+mime+';base64,'+readFileSync('public/assets/'+file).toString('base64');
const images=Object.fromEntries(readdirSync('public/assets/products').filter(n=>n.endsWith('.svg')).map(n=>['/assets/products/'+n,asset('products/'+n,'image/svg+xml')]));
const bundle=await build({entryPoints:['public/js/main.js'],write:false,bundle:true,format:'iife',minify:true,
 plugins:[{name:'standalone',setup(b){
   b.onLoad({filter:/seed\.js$/},()=>({contents:'export const seed='+JSON.stringify(seed)}));
   b.onResolve({filter:/\/seed\.js$/},()=>({path:process.cwd()+'/mobile/seed.js'}));
   b.onLoad({filter:/[\\/]core[\\/]api\.js$/},()=>({contents:read('mobile/api.js'),resolveDir:process.cwd()+'/mobile'}));
   b.onLoad({filter:/product-utils\.mjs$/},a=>({contents:read(a.path).replace('export function defaultImage(', 'function imagePath(')+'\nconst images='+JSON.stringify(images)+'; export function defaultImage(p){return images[imagePath(p)]}'}));
   b.onLoad({filter:/auth\.js$/},a=>({contents:read(a.path).replace(/export async function authScreen[\s\S]*?(?=export async function enter)/,read('mobile/chooser.js')+'\n').replace(/export function setup\(\)[\s\S]*/, 'export function setup(){authScreen()}')}));
   b.onLoad({filter:/navigation\.js$/},a=>({contents:read(a.path)
     .replace(/export function connect\(\)[\s\S]*?(?=export function render\()/,'export function connect(){}\n')
     .replace('history.pushState(null, \'\', path);',"location.hash = path;")
     .replace("if (location.pathname !== '/') history.pushState(null, '', '/');","if(location.hash)location.hash='';")
     .replace('n.innerHTML = items','n.innerHTML = items.filter(([,t])=>["Маси и нарачки","Преглед","Ценовник","Сторнирања","Продадени артикли"].includes(t))')}));
   b.onLoad({filter:/[\\/]core[\\/]ui\.js$/},a=>({contents:read(a.path).replace('location.pathname.match','location.hash.slice(1).match').replace('href="/bills/','href="#/bills/')}));
   b.onLoad({filter:/application\.js$/},a=>({contents:read(a.path).replace('navigateApp(link.pathname)','navigateApp(link.hash.slice(1))')}));
 }}]});
let html=read('public/index.html').replace(/<link[^>]+fonts\.[^>]+>/g,'').replace(/<link\s+rel="preconnect"[^>]+>/g,'');
const css=(name)=>read('public/styles/'+name).replace(/@import url\("([^"]+)"\);/g,(_,n)=>css(n));
html=html.replace(/<link rel="stylesheet" href="\/styles\/([^"]+)" \/>/g,(_,name)=>'<style>'+css(name)+'</style>')
 .replace('</head>','<style>'+read('mobile/chooser.css')+'</style></head>')
 .replace(/<script type="module".*?<\/script>/,()=>'<script>'+bundle.outputFiles[0].text.replaceAll('/assets/taverna.png',asset('taverna.png','image/png')).replace(/<\/script/gi,'<\\/script')+'</script>');
mkdirSync('dist/site',{recursive:true});
writeFileSync('dist/site/index.html',html);
