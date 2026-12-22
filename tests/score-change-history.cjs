const {setup,contexts}=require('./dom-harness.cjs');
const {backendHarness}=require('./backend-harness.cjs');
const assert=require('node:assert/strict');
const server=backendHarness('worker/rules.js');
const board={boardId:'scoring-history-test',shareToken:'TESTTOKEN',gameName:'Scoring history test',winnerRule:'every-score',sport:'football',teamA:'Rams',teamB:'Chiefs',teamAEdge:'top',board:Array.from({length:100},(_,i)=>({slot:i+1,player:'Player '+i,color:'#123456'})),topNums:[0,1,2,3,4,5,6,7,8,9],leftNums:[0,1,2,3,4,5,6,7,8,9],locked:true,final:true};
const teams=[{homeAway:'home',team:{name:'Rams'},score:'7',linescores:[]},{homeAway:'away',team:{name:'Chiefs'},score:'3',linescores:[]}];
const event={date:new Date().toISOString(),id:'1234',name:'Rams vs Chiefs',status:{period:2,type:{detail:'Q2'}},competitions:[{competitors:teams}]};
let summary={header:{id:'1234',competitions:event.competitions},scoringPlays:[{id:'td',homeScore:6,awayScore:0,period:{number:1},text:'Touchdown'},{id:'xp',homeScore:7,awayScore:0,period:{number:1},text:'Extra point'},{id:'fg',homeScore:7,awayScore:3,period:{number:2},text:'Field goal'}]};
let fail=false;
const route=async(url,opts={})=>{
 if(String(url).includes('/summary?')){if(fail)throw Error('Offline test');return{ok:true,json:async()=>summary}}
 if(String(url).includes('/scoreboard?'))return{ok:true,json:async()=>({events:[event]})};
 return{ok:true,json:async()=>opts.body?server.post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))};
};
(async()=>{
 assert(server.post({action:'saveBoard',board}).ok);
 const h=await setup();h.w.fetch=route;h.w.__board=board;h.e('setState(__board);safeStoreSaved([{...__board,id:__board.boardId,title:__board.gameName}])');
 assert(await h.e('checkGame()'));assert.equal(h.w.document.querySelectorAll('#scoreChangeWinners li').length,2);assert.match(h.w.document.querySelector('#scoreChangeWinners').textContent,/7 – 0.*Player 7/);
 const remote=server.get({action:'board',token:'TESTTOKEN'}).board;assert.equal(remote.gameCheck.scoreChanges.length,2);assert.deepEqual(remote.topNums,board.topNums);assert.deepEqual(remote.board.map(c=>c.player),board.board.map(c=>c.player));
 assert(await h.e('checkGame()'));assert.equal(h.w.document.querySelectorAll('#scoreChangeWinners li').length,2);
 fail=true;assert(await h.e('checkGame()'));assert.equal(h.w.document.querySelectorAll('#scoreChangeWinners li').length,2);assert.match(h.w.document.getElementById('scoreHistoryStatus').textContent,/not refreshed/);
 fail=false;summary={...summary,scoringPlays:[{id:'corrected-fg',homeScore:7,awayScore:3,period:{number:2},text:'Incomplete combined score'}]};assert(await h.e('checkGame()'));assert.equal(h.w.document.querySelectorAll('#scoreChangeWinners li').length,2);assert.match(h.w.document.getElementById('scoreHistoryStatus').textContent,/not refreshed/);
 const guest=await setup(true);guest.w.__remote=remote;guest.e('applyGuestBoard(__remote)');assert.equal(guest.w.document.querySelectorAll('#scoreChangeWinners li').length,2);
 h.w.__other={...board,teamA:'Bills',teamB:'Jets'};h.e('setState(__other)');assert.equal(h.w.document.querySelectorAll('#scoreChangeWinners li').length,0);
 console.log('PASS scoring history: Check Game, saved backend history, unchanged picks/numbers, repeat refresh, offline preservation, incomplete-history rejection, shared viewer, board isolation');
 contexts.forEach(d=>d.window.close());
})().catch(e=>{console.error(e);contexts.forEach(d=>d.window.close());process.exitCode=1});
