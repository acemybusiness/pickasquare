process.chdir(require('node:path').resolve(__dirname,'..'));
const {JSDOM}=require('jsdom');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const {createCanvas,Image,GlobalFonts}=require('@napi-rs/canvas');
GlobalFonts.registerFromPath('fonts/Handwriting-Regular.ttf','Square Handwriting');GlobalFonts.registerFromPath('fonts/Handwriting-Bold.ttf','Square Handwriting');
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const source=fs.readFileSync(process.env.PAS_TEST_HTML||'index.html','utf8');
const results=[],contexts=[];let current;
async function test(name,fn){try{await fn();results.push({name,status:'PASS'})}catch(e){results.push({name,status:'FAIL',detail:e.message});console.log('FAIL',name,e.message)}}
async function setup(publicMode=false){
 const dom=new JSDOM(source,{url:'https://pick-a-square-test.invalid/index.html'+(publicMode?'?board=TESTTOKEN':''),runScripts:'outside-only',pretendToBeVisual:true});contexts.push(dom);const w=dom.window;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.Blob=Blob;w.File=File;w.structuredClone=structuredClone;w.indexedDB=new IDBFactory();w.IDBKeyRange=IDBKeyRange;w.URL.createObjectURL=URL.createObjectURL;w.URL.revokeObjectURL=URL.revokeObjectURL;w.HTMLElement.prototype.scrollIntoView=function(){};w.document.execCommand=()=>false;
 const canvases=new WeakMap();function real(c){let b=canvases.get(c);if(!b){b=createCanvas(c.width||300,c.height||150);canvases.set(c,b)}if(b.width!==c.width)b.width=c.width;if(b.height!==c.height)b.height=c.height;return b}
 w.HTMLCanvasElement.prototype.getContext=function(){const ctx=real(this).getContext('2d');return new Proxy(ctx,{get(t,k){if(k==='drawImage')return (img,...args)=>{if(img instanceof w.HTMLCanvasElement)img=real(img);return t.drawImage(img,...args)};const v=t[k];return typeof v==='function'?v.bind(t):v},set(t,k,v){t[k]=v;return true}})};
 w.HTMLCanvasElement.prototype.toBlob=function(cb,type='image/png',q){try{const buf=real(this).toBuffer(type,type==='image/jpeg'?{quality:q}:undefined);setTimeout(()=>cb(new Blob([buf],{type})),0)}catch(e){cb(null)}};
 w.HTMLCanvasElement.prototype.toDataURL=function(...a){return real(this).toDataURL(...a)};
 w.Image=class extends Image{set src(v){if(String(v).startsWith('blob:')){fetch(v).then(r=>r.arrayBuffer()).then(b=>{super.src=Buffer.from(b)}).catch(e=>this.onerror?.(e))}else if(/^https:\/\/pick-a-square-test\.invalid\/(?:venue-[a-z]+|app-backdrop)\.webp$/.test(String(v))){
   super.src=fs.readFileSync(String(v).split('/').at(-1));
  }else super.src=v}get src(){return super.src}};
 const remote=new Map(),requests=[],downloads=[];w.HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,url:this.href})};
 w.fetch=async(url,opts={})=>{let u=new URL(url),data=opts.body?JSON.parse(opts.body):Object.fromEntries(u.searchParams);requests.push(data);let out;
 if(data.action==='ping')out={ok:true,version:'TEST BACKEND'};
 else if(data.action==='board')out=remote.has(data.token)?{ok:true,board:structuredClone(remote.get(data.token))}:{ok:false,error:'BOARD_NOT_FOUND'};
 else if(data.action==='saveBoard'){remote.set(data.board.shareToken,structuredClone(data.board));out={ok:true}}
 else if(data.action==='claimSquare'){const r=remote.get(data.token),c=r?.board[data.squareIndex];if(!r)out={ok:false,error:'BOARD_NOT_FOUND'};else if(r.locked||r.final)out={ok:false,error:'board_locked'};else if(c.player||c.imgRef)out={ok:false,error:'SQUARE_TAKEN'};else{r.board[data.squareIndex]={slot:data.squareIndex+1,player:data.playerName,color:data.playerColor,time:Date.now()};out={ok:true}}}
 else out={ok:false,error:'unknown_action'};return {json:async()=>out};};
 const logs=[];w.console={...console,error:(...a)=>logs.push(a.map(String).join(' ')),warn:(...a)=>logs.push(a.map(String).join(' '))};
 let script=[...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).join('\n').replace(/\bboot\(\);/,'');vm.runInContext(script,dom.getInternalVMContext());if(!publicMode)await vm.runInContext('boot()',dom.getInternalVMContext());current={w,e:s=>vm.runInContext(s,dom.getInternalVMContext()),remote,requests,downloads,real,logs,dom};return current;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

module.exports={setup,test,results,sleep,contexts};
