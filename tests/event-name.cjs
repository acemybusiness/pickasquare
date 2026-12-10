const {setup,contexts}=require('./dom-harness.cjs');const {backendHarness}=require('./backend-harness.cjs');const assert=require('node:assert/strict');
const server=backendHarness('worker/rules.js');const route=async(url,opts={})=>({json:async()=>opts.body?server.post(JSON.parse(opts.body)):server.get(Object.fromEntries(new URL(url).searchParams))});
(async()=>{
 const h=await setup();h.w.fetch=route;
 assert.equal(h.w.document.querySelector('label[for="gameName"]').textContent,'Event Name (optional)');assert.equal(h.w.document.getElementById('gameName').value,'Football');
 h.e('$("gameName").value="";$("teamA").value="Rams";$("teamB").value="Chiefs"');assert(await h.e('verifiedManualSave()'));
 let saved=h.e('activeSaved()'),remote=server.get({action:'board',token:saved.shareToken}).board;
 assert.equal(saved.gameName,'Rams vs Chiefs');assert.equal(saved.eventName,'Football');assert.equal(remote.eventName,'Football');assert.equal(remote.gameName,'Rams vs Chiefs');assert.equal(remote.claimed,0);
 h.w.__remote=remote;h.e('setState(__remote)');assert.equal(h.w.document.getElementById('gameName').value,'Football');assert.equal(h.w.document.getElementById('teamA').value,'Rams');assert.equal(h.e('topNums.length'),0);console.log('PASS teams alone save and reopen an empty board with Football as the optional event default');
 h.e('$("teamA").value="Bears";saveMatchupEdit();flushMatchupEdit()');await h.e('cloudSave(activeSaved())');remote=server.get({action:'board',token:saved.shareToken}).board;assert.equal(remote.gameName,'Bears vs Chiefs');assert(!h.w.document.getElementById('renameBoardModal').classList.contains('show'));console.log('PASS matchup-only saved identity updates with team corrections without requiring an event name');
 h.e('startNewBoard();$("teamA").value="RAMS";$("teamB").value="CHIEFS"');assert(await h.e('verifiedManualSave()'));h.e('startNewBoard();$("teamA").value="  rams  ";$("teamB").value="chiefs"');assert.equal(await h.e('verifiedManualSave()'),false);console.log('PASS matchup-only names retain normalized duplicate protection');
 h.e('resetCurrentBoard(false);$("gameName").value="Thanksgiving";$("teamA").value="Lions";$("teamB").value="Bears"');assert(await h.e('verifiedManualSave()'));saved=h.e('activeSaved()');assert.equal(saved.gameName,'Thanksgiving');assert.equal(saved.eventName,'Thanksgiving');console.log('PASS custom event names remain available and preserve existing naming behavior');
 const api=server.post({action:'saveBoard',board:{boardId:'api-team',shareToken:'api-team-token',teamA:'Jets',teamB:'Bills',board:Array.from({length:100},(_,i)=>({slot:i+1})),cost:0}});assert(api.ok);assert.equal(api.board.gameName,'Jets vs Bills');assert.equal(api.board.eventName,'Football');console.log('PASS server independently supports team-only board creation');
 for(const c of contexts)c.window.close();
})().catch(e=>{console.error(e);contexts.forEach(c=>c.window.close());process.exit(1)});
