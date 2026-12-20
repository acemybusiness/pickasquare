import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join,relative} from 'node:path';
const [directory='dist/local-release',output='Pick-A-Square-v1.9.0-Working-Copy.html']=process.argv.slice(2);
let html=await readFile(join(directory,'index.html'),'utf8');
async function walk(path){const rows=[];for(const entry of await readdir(path,{withFileTypes:true})){const file=join(path,entry.name);if(entry.isDirectory())rows.push(...await walk(file));else rows.push(file)}return rows}
for(const file of await walk(directory)){
 const mime=file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.ttf')?'font/ttf':file.endsWith('handwritten-digits-v1.json')?'application/json':'';if(!mime)continue;
 const name=relative(directory,file).replaceAll('\\','/'),url='data:'+mime+';base64,'+(await readFile(file)).toString('base64');
 for(const quote of ['"',"'"])html=html.replaceAll(quote+name+quote,quote+url+quote);
}
html=html.replace('<body','<body data-working-copy="true"');
html=html.replace(/(<body[^>]*>)/,'$1<div style="padding:10px 12px;text-align:center;background:#1b102b;color:#fff2bd;font:14px Arial;border-bottom:1px solid #9871bb">Working copy · saves on this device. Live schedules and scores need internet.</div>');
await writeFile(output,html);console.log(output+' · '+Buffer.byteLength(html)+' bytes');
