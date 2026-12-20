const vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
function backendHarness(filename){
 const metrics={opens:0,appends:0,sets:0,flushes:0};
 const sheets=new Map(),locks={held:false,acquires:0,releases:0};
 class Sheet{
  constructor(name){this.name=name;this.rows=[]}
  getLastRow(){let n=this.rows.length;while(n&&!this.rows[n-1].some(x=>x!==''&&x!=null))n--;return n}
  getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length))}
  setFrozenRows(){}
  appendRow(r){metrics.appends++;this.rows.push(structuredClone(r));return this}
  deleteRow(n){this.rows.splice(n-1,1)}
  getRange(row,col,nrows=1,ncols=1){const sh=this;return{
   getValues(){return Array.from({length:nrows},(_,i)=>Array.from({length:ncols},(_,j)=>sh.rows[row-1+i]?.[col-1+j]??''))},
   setValues(values){metrics.sets++;if(values.length!==nrows||values.some(r=>r.length!==ncols))throw Error('range size mismatch');for(let i=0;i<nrows;i++){sh.rows[row-1+i]??=[];for(let j=0;j<ncols;j++)sh.rows[row-1+i][col-1+j]=structuredClone(values[i][j])}return this},
   getValue(){return this.getValues()[0][0]},setValue(v){this.setValues([[v]]);return this}
  }}
 }
 const ss={getId:()=> 'diagnostic-only',getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s}};
 const context=vm.createContext({console,Date,JSON,Math,Number,String,Array,Set,Object,Error,LockService:{getScriptLock:()=>({waitLock(){if(locks.held)throw Error('simulated concurrent lock');locks.held=true;locks.acquires++},releaseLock(){locks.held=false;locks.releases++}})},SpreadsheetApp:{openById:()=>{metrics.opens++;return ss},flush:()=>{metrics.flushes++}},PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})},Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url')},ContentService:{MimeType:{JSON:'JSON',JAVASCRIPT:'JS'},createTextOutput:s=>({setMimeType(){return this},getContent:()=>s})}});
 context.edition={version:'v1.0.0'};context.origin='https://pick-a-square-test.invalid';
 vm.runInContext(fs.readFileSync(filename,'utf8').replace('function keyHash_(){return claimHash;}','function keyHash_(value){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value)))}'),context);const invoke=(name,arg)=>{context.__arg=arg;return JSON.parse(vm.runInContext(`${name}(__arg).getContent()`,context))};
 return{post:b=>['board','photoTiles'].includes(b.action)?invoke('doGet',{parameter:b}):invoke('doPost',{postData:{contents:JSON.stringify(b)}}),get:p=>invoke('doGet',{parameter:p}),sheets,locks,metrics,context,eval:s=>vm.runInContext(s,context)};
}
module.exports={backendHarness};
