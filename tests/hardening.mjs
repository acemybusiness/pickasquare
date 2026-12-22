import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const origin='https://pick-a-square.test',env={DB:{prepare(){throw Error('Invalid requests must not read the board database')}}};
async function errorFor(body,headers={}){const r=await worker.fetch(new Request(origin+'/api/boards',{method:'POST',body,headers}),env);assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');return(await r.json()).error}
assert.equal(await errorFor('{'), 'INVALID_REQUEST');assert.equal(await errorFor('[1,2]'),'INVALID_REQUEST');assert.equal(await errorFor('{"action":"not-an-action"}'),'UNKNOWN_ACTION');assert.equal(await errorFor('{}',{'Content-Length':'5000001'}),'REQUEST_TOO_LARGE');
let cancelled=false;const stream=new ReadableStream({pull(c){c.enqueue(new Uint8Array(100_000))},cancel(){cancelled=true}});const r=await worker.fetch(new Request(origin+'/api/boards',{method:'POST',body:stream,duplex:'half'}),env);assert.equal((await r.json()).error,'REQUEST_TOO_LARGE');assert(cancelled);
const page=await worker.fetch(new Request(origin+'/'),{});assert.equal(page.headers.get('Referrer-Policy'),'no-referrer');assert.match(page.headers.get('Content-Security-Policy'),/object-src 'none'/);
const listeners={},stored=new Map(),keys=[],network=[];
const cache={match:async key=>stored.get(key),put:async(key,res)=>{keys.push(key);stored.set(key,res)}};
const sw=await readFile('dist/web/sw.js','utf8');vm.runInNewContext(sw,{URL,Set,self:{location:new URL(origin+'/sw.js'),addEventListener:(name,fn)=>{listeners[name]=fn}},caches:{open:async()=>cache},fetch:async req=>{network.push(req.url);return{ok:true,type:'basic',clone(){return this}}}});
async function get(path,mode='cors'){let promise;listeners.fetch({request:{method:'GET',url:new URL(path,origin).href,mode},respondWith(p){promise=p}});if(promise){await promise;await new Promise(setImmediate)}return !!promise}
assert.equal(await get('/api/boards?action=board'),false);assert.equal(await get('/unrelated/private-file'),false);assert.equal(await get('https://other.test/app-icon.png'),false);assert.equal(await get('/app-icon.png?version=1'),true);assert.equal(await get('/app-icon.png?version=2'),true);assert.deepEqual(keys,[origin+'/app-icon.png']);assert.equal(network.length,1);
console.log('PASS hardening: bounded streaming requests, safe errors, invalid-action early rejection, privacy/content headers, shell-only offline caching and bounded asset cache keys');
