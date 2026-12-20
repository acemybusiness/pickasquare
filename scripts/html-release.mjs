import {transform} from 'esbuild';
export async function minifyHtml(html){
 const replacements=[];
 for(const match of html.matchAll(/<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g)){
  if(!match[3].trim()||match[1]==='script'&&(/\bsrc=/.test(match[2])||/application\/(?:json|ld\+json)/.test(match[2])))continue;
  const result=await transform(match[3],{loader:match[1]==='style'?'css':'js',minify:true,target:'es2022',legalComments:'none'});
  replacements.push([match[0],'<'+match[1]+match[2]+'>'+result.code.replace(/<\/script/gi,'<\\/script')+'</'+match[1]+'>']);
 }
 for(const[from,to]of replacements)html=html.replace(from,to);
 return html.replace(/<!--[\s\S]*?-->/g,'');
}
