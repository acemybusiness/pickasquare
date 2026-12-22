const path=require('node:path');
process.env.PAS_TEST_HTML=path.resolve(__dirname,'../dist/portable-test.html');
const {setup,contexts,sleep}=require('./dom-harness.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const h=await setup(),{w,e}=h;let requests=0;
 w.fetch=async url=>{if(String(url).startsWith('data:'))return fetch(url);requests++;throw Error('This offline portable test must not contact a server')};
 assert(e('EDITION.localOnly'));Object.defineProperty(w.crypto,'randomUUID',{configurable:true,value:undefined});assert.equal(w.document.querySelectorAll('input[type="date"]').length,0);assert(w.document.getElementById('scoreCalendarOpen').hidden);
 for(const kind of ['football','hockey','soccer','basketball','baseball']){
  assert(e(`appAssetUrl('venue-${kind}.webp')`).startsWith('data:image/webp;base64,'));
  e(`$('boardSport').value='${kind}';switchSport()`);
  assert(w.getComputedStyle(w.document.body).getPropertyValue('--picker-art').includes('data:image/webp;base64,'));
 }
 assert(e("appAssetUrl('handwritten-digits-v1.json')").startsWith('data:application/json;base64,'));assert.equal((await e('loadHandwrittenDigitModel()')).hiddenSize,96);
 assert(!/url\(\s*['"]?(?:\.\/)?(?:picker-|venue-|app-backdrop|fonts\/)/.test(fs.readFileSync(process.env.PAS_TEST_HTML,'utf8')));
 e("resetCurrentBoard(false);$('gameName').value='Portable QA';$('playerName').value='QA Player';$('randomQty').value='3';selectionOn=true;randomFill()");
 assert.equal(e('board.filter(isClaimedCell).length'),3);assert(await e('verifiedManualSave()'));const saved=e('activeSaved()');assert(saved);assert.match(w.document.getElementById('savedList').textContent,/Share PNG/);assert.equal(requests,0);
 w.__id=saved.id;e('resetCurrentBoard(false)');assert(await e('loadState(__id)'));assert.equal(e('board.filter(isClaimedCell).length'),3);assert.equal(requests,0);
 const before=h.downloads.length;await e('shareSaved(__id)');assert.equal(h.downloads.length,before);assert(w.document.getElementById('exportMatchupDialog').open);
 e("$('exportTopTeam').value='Rams';$('exportSideTeam').value='Chiefs'");await e("$('exportMatchupForm').onsubmit({preventDefault(){}})");assert.equal(h.downloads.length,before+1);assert.equal(requests,0);
 assert.equal(e('matchupAxes(findSaved(__id)).top'),'Rams');assert.equal(e('matchupAxes(findSaved(__id)).left'),'Chiefs');
 await e('shareSaved(__id)');assert.equal(h.downloads.length,before+2);assert(!w.document.getElementById('exportMatchupDialog').open);
 // Exporting the active saved card must use edits already visible on screen,
 // including edits still waiting for the autosave timer.
 e("const stored=findSaved(__id);stored.teamA='';stored.teamB='';replaceSavedRecord(stored);$('teamA').value='Seahawks';$('teamB').value='Rams'");
 await e('shareSaved(__id)');assert.equal(h.downloads.length,before+3);assert(!w.document.getElementById('exportMatchupDialog').open);
 e("startNewBoard(25);$('gameName').value='Portable Full 25';$('boardSport').value='hockey';switchSport();$('playerName').value='Full QA';$('randomQty').value='25';selectionOn=true;randomFill()");await sleep(100);assert(e('activeBoardLocked'));assert.equal(e('board.length'),25);assert.equal(e('new Set(topNums).size'),10);assert.equal(e('new Set(leftNums).size'),10);assert.equal(w.document.getElementById('boardSport').disabled,false);assert.equal(w.document.getElementById('gameCalendarOpen').disabled,false);assert(await e('verifiedManualSave()'));const completed=e('activeSaved()');assert(completed.locked);assert.equal(requests,0);
 w.confirm=()=>true;w.__completed=completed.id;await e('deleteSaved(__completed)');assert.equal(e('findSaved(__completed)'),undefined);assert.equal(requests,0);
 // Update an existing local photo board through the shipped minified UI.
 w.__firstId=saved.id;e("ocrState.review=Array(100).fill(true);$('ocrWorkCanvas').width=1000;$('ocrWorkCanvas').height=1000;$('ocrWorkCanvas').getContext('2d').fillRect(0,0,1000,1000);renderPhotoSaveTargets();choosePhotoSaveTarget(__firstId);$('photoNumberMode').value='generate'");
 await e('importGridAsImages()');assert.equal(e('getSaved().length'),1);assert.equal(e('activeSaved().id'),saved.id);assert.equal(e('activeSaved().board.filter(c=>c.imgRef).length'),100);assert.equal(requests,0);
 e("startNewBoard(100);$('gameType').value='five-sq';chooseGameType()");assert.equal(e('sport'),'football');assert.match(e("$('gameName').value"),/^5 SQ/);for(let i=0;i<5;i++)w.document.getElementById('fiveSqName'+i).value='Preset QA '+i;
 assert(await e('fillFiveSq()'));assert.deepEqual(Array.from(e('players().map(p=>p.count)')),[20,20,20,20,20]);assert.equal(w.document.getElementById('pot').textContent,'$100');assert.equal(e('activeSaved().gameType'),'five-sq');assert(w.document.getElementById('scoreChangeHistory').hidden);assert.equal(w.document.querySelectorAll('.quarterResult').length,2);assert.equal(requests,0);
 const presetId=e('activeSaved().id'),originalAxes=e('JSON.stringify([topNums,leftNums])');e("$('winnerRule').value='every-score';chooseWinnerRule();setMatchupState({teamA:'QA Home',teamB:'QA Away',gameLeague:'nfl'})");assert.equal(e('activeSaved().winnerRule'),'every-score');
 w.__event={id:'987',competitions:[{competitors:[{homeAway:'home',team:{name:'QA Home'},score:'7'},{homeAway:'away',team:{name:'QA Away'},score:'3'}]}]};w.__summary={header:{id:'987',competitions:w.__event.competitions},scoringPlays:[{id:'td',homeScore:6,awayScore:0,text:'Touchdown'},{id:'xp',homeScore:7,awayScore:0,text:'Extra point good'},{id:'fg',homeScore:7,awayScore:3,text:'Field goal'}]};
 e("gameCheck=sanitizeGameCheck({eventId:'987',teamA:'QA Home',teamB:'QA Away',sport:'football',league:'nfl',status:'Q2',checkedAt:new Date().toISOString(),quarters:[],scoreChanges:scoreChangesFromSummary(__summary,__event,getState()),scoreHistoryRule:'scoring-v2'});renderGameCheck()");assert.equal(w.document.querySelectorAll('#scoreChangeWinners li').length,2);assert(!w.document.getElementById('scoreChangeWinners').textContent.includes('6 – 0'));assert(await e('verifiedManualSave()'));assert.equal(e('activeSaved().id'),presetId);assert.equal(e('JSON.stringify([topNums,leftNums])'),originalAxes);assert.equal(requests,0);
 console.log('PASS actual portable HTML: all sports artwork/fonts bundled, one date surface, offline picks/save/load, image sharing and zero board-server requests');
 contexts.forEach(d=>d.window.close());
})().catch(err=>{console.error(err);contexts.forEach(d=>d.window.close());process.exitCode=1});
