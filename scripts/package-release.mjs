import {readFile,writeFile,cp,mkdir,readdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {transform} from 'esbuild';
import {minifyHtml} from './html-release.mjs';
const [source='dist/web',destination='dist/release-web']=process.argv.slice(2);
if(resolve(source)===resolve(destination))throw Error('Keep editable build separate from release output');
await mkdir(destination,{recursive:true});await cp(source,destination,{recursive:true});
for(const name of await readdir(destination)){
 const path=destination+'/'+name;
 if(name.endsWith('.html'))await writeFile(path,await minifyHtml(await readFile(path,'utf8')));
 if(name==='sw.js'){const result=await transform(await readFile(path,'utf8'),{loader:'js',minify:true,target:'es2022',legalComments:'none'});await writeFile(path,result.code)}
}
console.log('Minified release saved to '+relative(process.cwd(),resolve(destination))+'; editable source retained.');
