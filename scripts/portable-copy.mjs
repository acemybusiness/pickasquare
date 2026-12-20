import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {minifyHtml} from './html-release.mjs';
const [directory='dist/local-release',output='Pick-A-Square-v1.9.1-Working-Copy.html']=process.argv.slice(2);
let html=await readFile(join(directory,'index.html'),'utf8');
async function walk(path){const rows=[];for(const entry of await readdir(path,{withFileTypes:true})){const file=join(path,entry.name);if(entry.isDirectory())rows.push(...await walk(file));else rows.push(file)}return rows}
const assets={};
for(const file of await walk(directory)){
 const mime=file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.ttf')?'font/ttf':file.endsWith('handwritten-digits-v1.json')?'application/json':'';if(!mime)continue;
 const name=relative(directory,file).replaceAll('\\','/');assets[name]='data:'+mime+';base64,'+(await readFile(file)).toString('base64');
}
// Minifiers remove optional URL quotes. Handle both minified and editable CSS,
// not just string literals, so downloaded sports artwork remains visible.
html=html.replace(/url\(\s*(['"]?)([^'"()]+)\1\s*\)/g,(all,quote,name)=>assets[name.replace(/^\.\//,'')]?'url("'+assets[name.replace(/^\.\//,'')]+'")':all);
for(const [name,url]of Object.entries(assets).filter(([name])=>!(/^(?:venue-|app-backdrop)|handwritten-digits/.test(name))))for(const quoted of [name,'./'+name])for(const quote of ['"',"'"])html=html.replaceAll(quote+quoted+quote,quote+url+quote);
const runtime=Object.fromEntries(Object.entries(assets).filter(([name])=>/^(?:venue-|app-backdrop)|handwritten-digits/.test(name)));
html=html.replace('</head>','<script>window.__PAS_PORTABLE_ASSETS='+JSON.stringify(runtime).replace(/</g,'\\u003c')+';</script></head>');
html=html.replace(/<link\b[^>]*rel=["']manifest["'][^>]*>/g,'');
html=html.replace('<body','<body data-working-copy="true"');
html=html.replace(/(<body[^>]*>)/,'$1<div class="workingCopyNote">Saves on this device · Internet needed for live scores</div>');
html=await minifyHtml(html);
if(/url\(\s*['"]?(?:\.\/)?(?:picker-|venue-|app-backdrop|fonts\/)/.test(html))throw Error('Portable artwork still refers to external files');
await writeFile(output,html);console.log(output+' · '+Buffer.byteLength(html)+' bytes');
