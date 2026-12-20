import {readFile,writeFile,cp,mkdir,readdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {transform} from 'esbuild';
const [source='dist/web',destination='dist/release-web']=process.argv.slice(2);
if(resolve(source)===resolve(destination))throw Error('Keep editable build separate from release output');
await mkdir(destination,{recursive:true});await cp(source,destination,{recursive:true});
async function minifyHtml(html){
 const replacements=[];
 for(const match of html.matchAll(/<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g)){
  if(!match[3].trim()||match[1]==='script'&&(/\bsrc=/.test(match[2])||/application\/(?:json|ld\+json)/.test(match[2])))continue;
  const result=await transform(match[3],{loader:match[1]==='style'?'css':'js',minify:true,target:'es2022',legalComments:'none'});
  replacements.push([match[0],'<'+match[1]+match[2]+'>'+result.code.replace(/<\/script/gi,'<\\/script')+'</'+match[1]+'>']);
 }
 for(const[from,to]of replacements)html=html.replace(from,to);
 return html.replace(/<!--[\s\S]*?-->/g,'');
}
for(const name of await readdir(destination)){
 const path=destination+'/'+name;
 if(name.endsWith('.html'))await writeFile(path,await minifyHtml(await readFile(path,'utf8')));
 if(name==='sw.js'){const result=await transform(await readFile(path,'utf8'),{loader:'js',minify:true,target:'es2022',legalComments:'none'});await writeFile(path,result.code)}
}
console.log('Minified release saved to '+relative(process.cwd(),resolve(destination))+'; editable source retained.');
