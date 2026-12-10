process.chdir(require('node:path').resolve(__dirname,'..'));
const {setup,test,results,sleep,contexts}=require('./dom-harness.cjs');
const {backendHarness}=require('./backend-harness.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const server=backendHarness('worker/rules.js');
const cells=()=>Array.from({length:100},(_,i)=>({slot:i+1}));
const makeBoard=(id,name,extra={})=>({boardId:id,shareToken:'token-'+id,gameName:name,board:cells(),cost:2,topNums:[],leftNums:[],...extra});
const post=body=>server.post(body),get=token=>server.get({action:'board',token}).board;
async function bindGuest(id){const h=await setup(true);h.w.fetch=async(url,opts={})=>({json:async()=>opts.body?post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))});const w=h.w,e=h.e; // setup uses TESTTOKEN, seed a board using this token
 const b=makeBoard(id,'Guest '+id,{shareToken:'TESTTOKEN'});assert.equal(post({action:'saveBoard',board:b}).ok,true);e('render();startPlayerMode()');await sleep(15);return h;
}
(async()=>{
await test('Backend health advertises release and uniqueness support',()=>assert(server.get({action:'health'}).capabilities.includes('releaseSquares')));
await test('Backend ping remains compatible with older clients',()=>assert.equal(server.get({action:'ping'}).ok,true));
await test('Server creates a board under a lock',()=>{assert.equal(post({action:'saveBoard',board:makeBoard('a','Test Name')}).ok,true);assert(server.locks.acquires>0);assert.equal(server.locks.held,false)});
await test('Server rejects duplicate names with whitespace and letter-case differences',()=>{const r=post({action:'saveBoard',board:makeBoard('b','  TEST   NAME  ')});assert.equal(r.ok,false);assert.match(r.error,/DUPLICATE_BOARD_NAME/);assert.equal(server.sheets.get('Boards').getLastRow(),2)});
await test('Server rejects Unicode-equivalent duplicate names',()=>assert.match(post({action:'saveBoard',board:makeBoard('b','Ｔｅｓｔ　Ｎａｍｅ')}).error,/DUPLICATE_BOARD_NAME/));
await test('Updating the same board does not count as duplicate name',()=>assert.equal(post({action:'saveBoard',board:makeBoard('a','Test Name')}).ok,true));
await test('A second board cannot reuse a share token',()=>assert.match(post({action:'saveBoard',board:makeBoard('b','Different',{shareToken:'token-a'})}).error,/BOARD_TOKEN_IN_USE/));
await test('A different share token cannot overwrite an existing board ID',()=>assert.match(post({action:'saveBoard',board:makeBoard('a','Different',{shareToken:'different'})}).error,/BOARD_ID_IN_USE/));
const claim={action:'claimSquares',token:'token-a',squareIndexes:[0,11,22],playerName:'Sam',playerColor:'#219a12',requestId:'request-1',claimKey:'private-undo-key'};
await test('Batch claim saves all picks and returns the updated board',()=>{const r=post(claim);assert.equal(r.ok,true);assert.equal(r.claimedCount,3);assert.equal(r.board.board[11].player,'Sam')});
await test('Claim retry is idempotent and does not add duplicate pick records',()=>{const n=server.sheets.get('Picks').getLastRow();assert.equal(post(claim).repeated,true);assert.equal(server.sheets.get('Picks').getLastRow(),n)});
await test('Public board response never exposes private Undo hashes',()=>{const s=JSON.stringify(get('token-a'));assert(!s.includes('_claimHash'));assert(!s.includes('private-undo-key'))});
await test('Claim with a conflicting square cannot overwrite or partly fill a batch',()=>{const r=post({...claim,requestId:'other',squareIndexes:[0,33],playerName:'Scott'});assert.equal(r.ok,false);assert.equal(get('token-a').board[33].player,null)});
await test('Photo-reference squares count as occupied on the server',()=>{const b=makeBoard('photo','Photo');b.board[0]={slot:1,imgRef:'local-photo'};post({action:'saveBoard',board:b});const r=post({...claim,token:'token-photo',squareIndexes:[0]});assert.equal(r.ok,false);assert.equal(get('token-photo').claimed,1)});
await test('Invalid and out-of-range pick requests are rejected',()=>{for(const indices of [[-1],[100],[]])assert.equal(post({...claim,squareIndexes:indices}).ok,false)});
await test('Undo cannot release another action using only a player name',()=>{const r=post({action:'releaseSquares',token:'token-a',squareIndexes:[0],playerName:'Sam',claimRequestId:'request-1',claimKey:'wrong-key'});assert.equal(r.ok,false);assert.equal(get('token-a').board[0].player,'Sam')});
await test('Undo releases exactly the saved batch and keeps other players',()=>{post({...claim,requestId:'scott',squareIndexes:[44],playerName:'Scott',claimKey:'scott-key'});const r=post({action:'releaseSquares',token:'token-a',squareIndexes:[0,11,22],playerName:'Sam',claimRequestId:'request-1',claimKey:'private-undo-key'});assert.equal(r.ok,true);assert.equal(r.board.claimed,1);assert.equal(r.board.board[44].player,'Scott')});
await test('Undo retry is idempotent',()=>assert.equal(post({action:'releaseSquares',token:'token-a',squareIndexes:[0,11,22],playerName:'Sam',claimRequestId:'request-1',claimKey:'private-undo-key'}).ok,true));
await test('A stale Undo cannot clear a newer claim in the same square',()=>{post({...claim,requestId:'newer',squareIndexes:[0],playerName:'Scott',claimKey:'newer-key'});assert.equal(post({action:'releaseSquares',token:'token-a',squareIndexes:[0],playerName:'Sam',claimRequestId:'request-1',claimKey:'private-undo-key'}).ok,false)});
await test('An old owner upload cannot resurrect an undone guest pick',()=>{const b=makeBoard('stale','Stale Upload');post({action:'saveBoard',board:b});post({...claim,token:'token-stale',squareIndexes:[0],requestId:'stale-claim'});const stale=get('token-stale');post({action:'releaseSquares',token:'token-stale',squareIndexes:[0],playerName:'Sam',claimRequestId:'stale-claim',claimKey:'private-undo-key'});post({action:'saveBoard',board:stale});assert.equal(get('token-stale').board[0].player,null)});
await test('Server save merges concurrent guest picks instead of replacing them',()=>{const stale=makeBoard('merge','Merge');post({action:'saveBoard',board:stale});post({...claim,token:'token-merge',squareIndexes:[0]});stale.board[1]={slot:2,player:'Owner',color:'#ff0000',time:Date.now()};post({action:'saveBoard',board:stale});assert.equal(get('token-merge').board[0].player,'Sam');assert.equal(get('token-merge').board[1].player,'Owner')});
await test('Completed board metadata and number permutations survive backend round trip',()=>{const b=makeBoard('final','Completed',{locked:true,final:true,topNums:[9,8,7,6,5,4,3,2,1,0],leftNums:[0,1,2,3,4,5,6,7,8,9],gameDate:'2026-12-04',shareCode:'FINAL1'});b.board=b.board.map(c=>({...c,player:'Final',color:'#123456'}));assert.equal(post({action:'saveBoard',board:b}).ok,true);assert.deepEqual(get('token-final').topNums,b.topNums);assert.equal(get('FINAL1').gameDate,b.gameDate)});
await test('Locked board rejects guest picks and Undo',()=>{assert.equal(post({...claim,token:'token-final',squareIndexes:[0]}).ok,false);assert.equal(post({action:'releaseSquares',token:'token-final',squareIndexes:[0],playerName:'Final',claimRequestId:'x',claimKey:'y'}).ok,false)});
await test('Old save cannot unlock or replace a completed board',()=>{post({action:'saveBoard',board:makeBoard('final','Completed')});assert.equal(get('token-final').locked,true);assert.equal(get('token-final').claimed,100)});
await test('Incomplete boards cannot be marked complete',()=>assert.match(post({action:'saveBoard',board:makeBoard('bad-final','Bad Final',{final:true})}).error,/CANNOT_LOCK_INCOMPLETE_BOARD/));
await test('Server rejects invalid number rows before completing a board',()=>{const b=makeBoard('bad-nums','Bad Nums',{final:true,topNums:Array(10).fill(1),leftNums:Array(10).fill(1)});b.board=b.board.map(c=>({...c,player:'Final'}));assert.match(post({action:'saveBoard',board:b}).error,/NUMBER_ROWS_REQUIRED/)});
let h=await bindGuest('ui'),w=h.w,e=h.e;
await test('Guest interface has Undo, Random and Save Board without Confirm Picks',()=>{assert(w.document.getElementById('publicUndoBtn'));assert(w.document.getElementById('publicRandomBtn'));assert(w.document.getElementById('publicSaveBoardBtn'));assert(!w.document.getElementById('publicSavePicks'));assert(!w.document.body.textContent.includes('Confirm Picks'))});
await test('Guest must enter a name before any automatic save',async()=>{assert.equal(await e('queueGuestPick([0])'),false);assert.equal(get('TESTTOKEN').claimed,0)});
await test('Guest tap saves immediately through the actual backend batch endpoint',async()=>{e("$('publicPlayerName').value='Guest Sam'");w.document.querySelector('[data-index="0"]').click();await e('guestDrain');assert.equal(get('TESTTOKEN').board[0].player,'Guest Sam');assert.equal(e('guestHistory.length'),1);assert.equal(e('guestOutbox.length'),0)});
await test('Guest Undo clears its own pick and permits a replacement random pick',async()=>{assert.equal(await e('undoGuestPick()'),true);assert.equal(get('TESTTOKEN').board[0].player,null);e("$('publicRandomQty').value='4'");assert.equal(await e('publicRandomPick()'),true);assert.equal(get('TESTTOKEN').claimed,4)});
await test('Random batch uses different rows and columns when feasible',()=>{const indices=get('TESTTOKEN').board.flatMap((c,i)=>c.player==='Guest Sam'?[i]:[]);assert.equal(new Set(indices.map(i=>Math.floor(i/10))).size,4);assert.equal(new Set(indices.map(i=>i%10)).size,4)});
await test('Guest Undo removes the complete random action in one operation',async()=>{assert.equal(await e('undoGuestPick()'),true);assert.equal(get('TESTTOKEN').claimed,0)});
await test('Rapid taps serialize saves without losing either pick',async()=>{const a=e('queueGuestPick([1])'),b=e('queueGuestPick([12])');await Promise.all([a,b]);assert.equal(get('TESTTOKEN').claimed,2);assert.equal(e('guestHistory.length'),2)});
await test('Save Board stores a verified shared viewer copy locally',async()=>{assert.equal(await e('saveSharedBoardLocal()'),true);assert.equal(e('getSaved().length'),1);assert.equal(e('getSaved()[0].viewerCopy'),true);assert.equal(e('getSaved()[0].board[1].player'),'Guest Sam')});
await test('Saving the same shared board twice updates one record',async()=>{await e('saveSharedBoardLocal()');assert.equal(e('getSaved().length'),1)});
await test('A shared save refuses a different token with the same board name',async()=>{e("savedCache.push({id:'conflict',shareToken:'other-token',gameName:'  GUEST UI  ',board:emptyBoard()})");assert.equal(await e('saveSharedBoardLocal()'),false);assert.match(w.document.getElementById('publicPickHint').textContent,/different share link/);e("savedCache=savedCache.filter(s=>s.id!=='conflict')")});
await test('Network failure preserves an unsaved action and offers Retry Save',async()=>{const original=w.fetch;w.fetch=async()=>{throw Error('offline')};assert.equal(await e('queueGuestPick([23])'),false);assert.equal(e('guestOutbox.length'),1);assert.equal(w.document.getElementById('publicRetryBtn').hidden,false);assert.equal(get('TESTTOKEN').board[23].player,null);w.fetch=original});
await test('Retry Save persists the action once, then clears the outbox',async()=>{assert.equal(await e('drainGuestOutbox()'),true);assert.equal(get('TESTTOKEN').board[23].player,'Guest Sam');assert.equal(e('guestOutbox.length'),0);assert.equal(w.document.getElementById('publicRetryBtn').hidden,true)});
await test('Persisted guest history contains Undo proof only on the guest device',()=>{const stored=JSON.parse(w.sessionStorage.getItem('pick-a-square:guest-v1:TESTTOKEN'));assert(stored.history.at(-1).claimKey);assert(!JSON.stringify(get('TESTTOKEN')).includes(stored.history.at(-1).claimKey))});
await test('Unsupported Undo action is reported without deleting saved picks',async()=>{const original=w.fetch;w.fetch=async(url,opts)=>JSON.parse(opts?.body||'{}').action==='releaseSquares'?{json:async()=>({ok:false,error:'UNKNOWN_ACTION'})}:original(url,opts);assert.equal(await e('undoGuestPick()'),false);assert.match(w.document.getElementById('publicPickHint').textContent,/updated board service/);assert.equal(get('TESTTOKEN').board[23].player,'Guest Sam');w.fetch=original;await e('drainGuestOutbox()')});
await test('Backend conflict during a manual pick does not overwrite another player',async()=>{const i=34;post({action:'claimSquares',token:'TESTTOKEN',squareIndexes:[i],playerName:'Other',playerColor:'#ff0101',requestId:'other-claim',claimKey:'other-key'});assert.equal(await e(`queueGuestPick([${i}])`),true);assert.equal(get('TESTTOKEN').board[i].player,'Other');assert.equal(e('guestOutbox.length'),0)});
await test('Random layout avoids occupied squares and has no duplicate indices',()=>{for(let n=1;n<=100;n++){e('board=emptyBoard()');w.__n=n;const a=e('spreadRandomSquares(Array.from({length:100},(_,i)=>i),__n,"Sam")');assert.equal(a.length,n);assert.equal(new Set(a).size,n)}});
await test('Ten random picks form a row/column matching over 100 trials',()=>{for(let k=0;k<100;k++){e('board=emptyBoard()');const a=e('spreadRandomSquares(Array.from({length:100},(_,i)=>i),10,"Sam")');assert.equal(new Set(a.map(i=>Math.floor(i/10))).size,10);assert.equal(new Set(a.map(i=>i%10)).size,10)}});
await test('Later random picks account for the same player’s existing rows/columns',()=>{e("board=emptyBoard();board[0]={player:'Sam'};board[11]={player:'Sam'}");const a=e('spreadRandomSquares(Array.from({length:100},(_,i)=>i).filter(i=>i!==0&&i!==11),8,"Sam")');assert(a.every(i=>Math.floor(i/10)>1&&i%10>1));assert.equal(new Set(a.map(i=>i%10)).size,8)});
await test('Random matching finds a perfect spread on a board where greedy choices can fail',()=>{e('board=emptyBoard()');for(let n=0;n<100;n++){const a=e('spreadRandomSquares([0,1,10],2,"Sam")');assert.deepEqual([...a].sort((a,b)=>a-b),[1,10])}});
await test('Crowded-board random picker chooses the least-repeat row/column layout',()=>{e('board=emptyBoard()');const open=[0,1,2,10,11,20],q=3;function cost(a){const r=Array(10).fill(0),c=Array(10).fill(0);a.forEach(i=>{r[Math.floor(i/10)]++;c[i%10]++});return [...r,...c].reduce((s,n)=>s+n*n,0)}const combos=[];for(let a=0;a<open.length;a++)for(let b=a+1;b<open.length;b++)for(let c=b+1;c<open.length;c++)combos.push([open[a],open[b],open[c]]);const optimum=Math.min(...combos.map(cost));for(let k=0;k<50;k++){const a=e('spreadRandomSquares([0,1,2,10,11,20],3,"Sam")');assert.equal(cost(a),optimum)}});
await test('Random Fill separates squares when a spread is available',()=>{
  const crowded=[2,3,4,7,11,12,14,15,16,17,19,20,23,27,29,39,42,44,45,46,52,53,54,58,62,71,74,76,81,83,84,88,90,94,95];
  for(let trial=0;trial<30;trial++){
    w.__taken=crowded;
    const picks=e(`board=emptyBoard();__taken.forEach(i=>board[i]={player:'Other'});board[11]={player:'Sam'};board[88]={player:'Sam'};spreadRandomSquares(board.flatMap((c,i)=>isClaimedCell(c)?[]:[i]),8,'Sam')`);
    const all=[11,88,...picks];
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const near=Math.abs(Math.floor(all[i]/10)-Math.floor(all[j]/10))+Math.abs(all[i]%10-all[j]%10);
      assert(near>1,'side-by-side picks: '+all[i]+','+all[j]);
    }
  }
});
await test('When a row must repeat, Random Fill leaves a gap beside existing and new picks',()=>{
  for(let trial=0;trial<30;trial++){
    const result=e("board=emptyBoard();board[4]={player:'Sam'};spreadRandomSquares([0,1,2,3,5,6,7,8,9],4,'Sam')");
    const all=[4,...result].sort((a,b)=>a-b);
    assert(all.slice(1).every((index,i)=>index-all[i]>1));
  }
});
await test('More than ten random picks balance unavoidable row/column reuse',()=>{e('board=emptyBoard()');const a=e('spreadRandomSquares(Array.from({length:100},(_,i)=>i),25,"Sam")');for(const by of [i=>Math.floor(i/10),i=>i%10]){const counts=Array(10).fill(0);a.forEach(i=>counts[by(i)]++);assert(Math.max(...counts)-Math.min(...counts)<=1)}});
await test('Sport-shaped color wheels preserve color mapping and reject touches outside the shape',()=>{
  assert.equal(e(`(() => {
    const canvas=$('colorWheelCanvas');
    canvas.getBoundingClientRect=()=>({left:0,top:0,width:canvas.width,height:canvas.height});
    for(const selectedSport of ['football','hockey','soccer','basketball','baseball','other']){
      sport=selectedSport;
      const {cx,cy,radius}=wheelGeometry(canvas);
      const sample=wheelColorAt(canvas,{clientX:cx,clientY:cy+radius*.64*wheelVerticalScale(0)});
      if(sample!=='#adff5c')return selectedSport+' hue';
      const outside=wheelColorAt(canvas,{clientX:cx+(selectedSport==='football'?radius*.9:0),
        clientY:cy+(selectedSport==='football'?0:radius*.85)});
      if((outside===null)!==['football','hockey'].includes(selectedSport))return selectedSport+' hit area';
      if(selectedSport==='football'&&!wheelColorAt(canvas,{clientX:cx,clientY:cy+radius*.85}))return 'vertical football';
      const image=wheelBase(canvas);
      if(image.data[3]!==0)return selectedSport+' transparent corner';
    }
    return 'ok';
  })()`),'ok');
});
await test('One hundred random picks complete within a practical computation time',()=>{e('board=emptyBoard()');const start=performance.now();assert.equal(e('spreadRandomSquares(Array.from({length:100},(_,i)=>i),100,"Sam")').length,100);assert(performance.now()-start<1500)});
// Owner sharing and duplicate-name checks use the same real server contract.
h=await setup();w=h.w;e=h.e;w.fetch=async(url,opts={})=>({json:async()=>opts.body?post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))});
await test('Owner save checks names and writes a new unique board',async()=>{e("$('gameName').value='Owner New';$('playerName').value='Owner';selectionOn=true;squareAction(0)");assert.equal(await e('verifiedManualSave()'),true);assert.match(w.document.getElementById('status').textContent,/live board ready/)});
await test('Owner duplicate local name is blocked before saving',()=>{e("startNewBoard();$('gameName').value='  OWNER   NEW  '");assert.equal(e('saveNamed()'),null)});
await test('Owner duplicate remote name is blocked and its link is not shared',async()=>{e("resetCurrentBoard(false);$('gameName').value='  TEST NAME  ';saveNamed()");await e('lastCloudPromise');let copied=false;w.document.execCommand=()=>{copied=true;return true};assert.equal(await e('shareHosted(activeSaved())'),false);assert.equal(copied,false);assert.match(w.document.getElementById('shareBoardUrl').textContent,/DUPLICATE_BOARD_NAME/)});
await test('Photo import refuses an existing name rather than inventing a suffixed duplicate',async()=>{e("resetCurrentBoard(false);ocrState.review=Array(100).fill(false);$('photoBoardName').value='  OWNER NEW ';$('photoBoardPrice').value='2'");e("$('photoNumberMode').value='generate'");await e('importGridAsImages()');assert.match(w.document.getElementById('photoImportMessage').textContent,/already saved/)});
await test('Guest save action calls only the backend’s supported plural claim action',()=>{const source=fs.readFileSync('index.html','utf8');assert(source.includes("action:'claimSquares'"));assert(!source.includes("action:'claimSquare'"));assert(!source.includes('claimViaBoardSave'));assert(!source.includes('function confirmPicks'))});
await test('Each function is defined once; old replacement implementations are removed',()=>{for(const path of ['index.html','worker/rules.js']){const s=fs.readFileSync(path,'utf8');const names=[...s.matchAll(/(?:async )?function\s+(\w+)\(/g)].map(x=>x[1]);assert.equal(names.length,new Set(names).size)}});
await test('Locks are released after failures as well as successful mutations',()=>assert.equal(server.locks.acquires,server.locks.releases));

await test('Verified Save rejects a remote duplicate before creating a local record',async()=>{e("resetCurrentBoard(false);$('gameName').value='  TEST NAME '");const n=e('getSaved().length');assert.equal(await e('verifiedManualSave()'),false);assert.equal(e('getSaved().length'),n)});
await test('Both public entry pages contain the exact same implementation',()=>assert.equal(fs.readFileSync('index.html','utf8'),fs.readFileSync('shared.html','utf8')));
await test('Service worker cache matches the release and caches the app icon',()=>{const sw=fs.readFileSync('sw.js','utf8');assert(/const APP_VERSION = "[0-9a-f]{16}"/.test(sw));assert(sw.includes('./app-icon.png'));assert(sw.includes('key.startsWith("pick-a-square:shell:")'))});
h=await setup(true);w=h.w;e=h.e;const actualFetch=async(url,opts={})=>({json:async()=>opts.body?post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))});w.fetch=actualFetch;e('render();startPlayerMode()');await sleep(15);e("$('publicPlayerName').value='Lost Response'");
await test('A lost response after server commit remains pending instead of claiming success',async()=>{let once=true;w.fetch=async(url,opts={})=>{const b=JSON.parse(opts.body||'{}');if(b.action==='claimSquares'&&once){once=false;post(b);throw Error('response lost')}return actualFetch(url,opts)};assert.equal(await e('queueGuestPick([70])'),false);assert.equal(get('TESTTOKEN').board[70].player,'Lost Response');assert.equal(e('guestOutbox.length'),1);w.fetch=actualFetch});
await test('Retry after a lost response verifies the same claim without duplicate history or records',async()=>{const n=server.sheets.get('Picks').getLastRow();assert.equal(await e('drainGuestOutbox()'),true);assert.equal(server.sheets.get('Picks').getLastRow(),n);assert.equal(e('guestHistory.length'),1);assert.equal(e('guestOutbox.length'),0)});
await test('That retried claim is still reversible with Undo',async()=>{assert.equal(await e('undoGuestPick()'),true);assert.equal(get('TESTTOKEN').board[70].player,null)});

await test('Locked boards with missing number metadata do not draw new random numbers',()=>{e('activeBoardLocked=true;board=emptyBoard().map(c=>({...c,player:"Final"}));topNums=[];leftNums=[];ensureNumbers()');assert.equal(e('topNums.length'),0);assert.equal(e('leftNums.length'),0)});
await test('Export refuses a completed board with missing original number rows',async()=>{assert.equal(await e('exportPNG()'),false);assert.match(w.document.getElementById('status').textContent,/original number rows/)});
await test('Legacy completed metadata can be restored from a matching original board without changing picks',()=>{const before=get('token-final');const sh=server.sheets.get('Boards');const row=server.eval("findRow_(ss_().getSheetByName('Boards'),1,'final')");sh.getRange(row,13).setValue('');assert.equal(get('token-final').topNums.length,0);const r=post({action:'saveBoard',board:before});assert.equal(r.ok,true);assert.deepEqual(get('token-final').topNums,before.topNums);assert.deepEqual(get('token-final').board,before.board)});

await test('Backend advertises atomic unique-color enforcement',()=>assert(server.get({action:'health'}).capabilities.includes('uniqueColors')));
const colorBoard=makeBoard('colors','Color Uniqueness');post({action:'saveBoard',board:colorBoard});
await test('Different players requesting the same color receive different colors under the server lock',()=>{post({...claim,token:'token-colors',squareIndexes:[0],playerName:'Color Alpha',playerColor:'#219a12',requestId:'color-a',claimKey:'color-key-a'});post({...claim,token:'token-colors',squareIndexes:[1],playerName:'Color Beta',playerColor:'#219a12',requestId:'color-b',claimKey:'color-key-b'});const b=get('token-colors').board;assert.notEqual(b[0].color,b[1].color)});
await test('A returning player retains the same color across additional squares',()=>{const previous=get('token-colors').board[0].color;post({...claim,token:'token-colors',squareIndexes:[2],playerName:'Color Alpha',playerColor:'#ff0000',requestId:'color-a2',claimKey:'color-key-a2'});assert.equal(get('token-colors').board[2].color,previous)});
await test('Short and long hexadecimal aliases cannot assign the same visible color to different players',()=>{post({...claim,token:'token-colors',squareIndexes:[3],playerName:'White A',playerColor:'#fff',requestId:'white-a',claimKey:'white-key-a'});post({...claim,token:'token-colors',squareIndexes:[4],playerName:'White B',playerColor:'#FFFFFF',requestId:'white-b',claimKey:'white-key-b'});const b=get('token-colors').board;assert.equal(b[3].color,'#ffffff');assert.notEqual(b[3].color,b[4].color)});
await test('Owner uploads also enforce distinct colors and one shade per player',()=>{const b=makeBoard('owner-colors','Owner Colors');b.board[0]={slot:1,player:'One',color:'#fff'};b.board[1]={slot:2,player:'Two',color:'#ffffff'};b.board[2]={slot:3,player:'One',color:'#00ff00'};const r=post({action:'saveBoard',board:b});assert.equal(r.ok,true);assert.equal(r.board.board[0].color,r.board.board[2].color);assert.notEqual(r.board.board[0].color,r.board.board[1].color)});
await test('Shared view displays the color actually assigned by the server',()=>{const state=get('token-colors');w.__colorState=state;e("$('publicPlayerName').value='Color Beta';$('publicPlayerColor').value='#219a12';applyGuestBoard(__colorState)");assert.equal(e("$('publicPlayerColor').value"),state.board[1].color)});
const summary={date:'2026-12-04',version:'MSA v4.9.0',environment:'Actual frontend + actual Apps Script code in JSDOM/native canvas/fake-indexeddb and in-memory Spreadsheet/Lock harness. Not production or physical device testing.',passed:results.filter(x=>x.status==='PASS').length,failed:results.filter(x=>x.status==='FAIL').length,tests:results};fs.writeFileSync('tests/results.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));for(const d of contexts)d.window.close();process.exit(summary.failed?1:0);
})().catch(err=>{console.error(err);contexts.forEach(d=>d.window.close());process.exit(1)});
