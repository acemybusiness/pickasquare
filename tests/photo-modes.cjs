const {setup,contexts}=require('./dom-harness.cjs');
const {backendHarness}=require('./backend-harness.cjs');
const {loadImage}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
const server=backendHarness('worker/rules.js');
const route=async(url,opts={})=>({json:async()=>opts.body?server.post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))});
const fixture=process.env.MATT_PHOTO_FIXTURE;
(async()=>{
 const h=await setup();h.w.fetch=route;
 const b={boardId:'photo-contract',shareToken:'photo-contract-token',gameName:'Photo Contract',board:Array.from({length:100},(_,i)=>({slot:i+1,...(i===0?{imgRef:'one'}:{})})),cost:0};
 assert(server.post({action:'saveBoard',board:b}).ok);
 const jpeg='data:image/jpeg;base64,/9j/2Q==';
 assert.equal(server.post({action:'savePhotoTiles',token:b.shareToken,tiles:[{id:'one',data:jpeg}]}).saved,1);
 assert.equal(server.post({action:'savePhotoTiles',token:b.shareToken,tiles:[{id:'one',data:'data:image/jpeg;base64,/9j/AA=='}]}).saved,0);
 assert.equal(server.get({action:'photoTiles',token:b.shareToken}).tiles[0].data,jpeg);
 assert.equal(server.post({action:'savePhotoTiles',token:b.shareToken,tiles:[{id:'not-owned',data:jpeg}]}).ok,false);
 assert.equal(server.post({action:'savePhotoTiles',token:b.shareToken,tiles:[{id:'one',data:'data:image/svg+xml;base64,AAAA'}]}).ok,false);
 assert.equal(server.get({action:'photoTiles',token:'missing'}).ok,false);
 console.log('PASS photo storage is board-scoped, immutable, idempotent, and rejects non-JPEG data');
 assert.equal(h.w.document.getElementById('photoNameMode'),null);assert.equal(h.w.document.getElementById('photoReadNamesBtn'),null);assert.equal(h.e('typeof readPhotoNames'),'undefined');console.log('PASS Photo imports preserve handwriting and have no typed-conversion flow');
 if(fixture){
  async function photoReady(name){const x=await setup();x.w.fetch=route;x.w.__photo=await loadImage(fixture);for(const [id,w,ht]of [['ocrSourceCanvas',1152,1536],['ocrWorkCanvas',1000,1000],['ocrCellCanvas',100,100]]){const c=x.w.document.getElementById(id);c.width=w;c.height=ht}x.e('autoReadPhotoNumbers=async()=>{};readPhotoGameDetails=async()=>false;ocrState.img=__photo;ocrState.quad=detectPrintedPhotoGrid(__photo);scanPhotoSquares()');x.w.document.getElementById('photoBoardName').value=name;x.w.document.getElementById('photoBoardPrice').value='0';x.w.document.getElementById('photoNumberMode').value='generate';return x}
  const owner=await photoReady('Handwritten Cross Device');
  await owner.e('importGridAsImages()');await owner.e('cloudSave(activeSaved())');
  const token=owner.e('activeShareToken'),remote=server.get({action:'board',token}).board;
  assert.equal(server.get({action:'photoTiles',token}).tiles.length,89);
  const other=await setup();other.w.fetch=route;other.w.__remote=remote;other.e('setState(__remote)');await other.e('hydrateBoardImages()');
  assert.equal(other.e('board.filter(c=>c.img).length'),89);assert.equal(other.e('board.filter(c=>!isClaimedCell(c)).length'),11);
  console.log('PASS supplied photo stays handwritten across independent device storage with 11 typed-pick openings');
  const open=owner.e('board.findIndex(c=>!isClaimedCell(c))');owner.w.__open=open;owner.e("$('playerName').value='New Player';selectionOn=true;squareAction(__open)");await owner.e('verifiedManualSave()');const filled=server.get({action:'board',token}).board;assert.equal(filled.board[open].player,'New Player');assert.equal(filled.board.filter(c=>c.imgRef).length,89);other.w.__filled=filled;other.e('setState(__filled)');assert(other.w.getComputedStyle(other.w.document.querySelector('[data-index="'+open+'"] .name')).fontFamily.includes('Square Handwriting'));console.log('PASS New picks use the handwriting font after sharing while 89 original photo squares remain intact');
 }
 for(const c of contexts)c.window.close();
})().catch(e=>{console.error(e);contexts.forEach(c=>c.window.close());process.exit(1)});
