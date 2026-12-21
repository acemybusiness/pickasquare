const {setup,contexts}=require('./dom-harness.cjs');const assert=require('node:assert/strict');
(async()=>{
 const h=await setup(),{w,e}=h;e('EDITION.localOnly=true');const initialRequests=h.requests.length;
 e(`$('gameName').value='Existing QA';$('teamA').value='Rams';$('teamB').value='Chiefs';board[0]={slot:1,player:'QA Player',color:'#55aaff'};saveNamed(false)`);const first=e('activeSaved()'),id=first.id;w.__id=id;
 e(`ocrState.review=Array.from({length:100},()=>true);$('ocrWorkCanvas').width=1000;$('ocrWorkCanvas').height=1000;$('ocrWorkCanvas').getContext('2d').fillRect(0,0,1000,1000);resetPhotoMatchup();renderPhotoSaveTargets()`);
 assert.equal(w.document.getElementById('photoTopTeam').value,'Rams');assert.equal(w.document.getElementById('photoLeftTeam').value,'Chiefs');assert.equal(w.document.getElementById('photoBoardName').value,'Existing QA');
 let calls=0;w.Tesseract={createWorker:async()=>{calls++;throw Error('Should use entered teams')}};await e('readPhotoGameDetails()');assert.equal(calls,0);assert.match(w.document.getElementById('photoMatchupStatus').textContent,/Top: Rams/);
 e(`$('photoImportMessage').textContent='That board name is already saved';$('photoBoardName').value='Changed QA';$('photoBoardName').dispatchEvent(new Event('input',{bubbles:true}))`);assert.equal(w.document.getElementById('photoImportMessage').textContent,'');
 e(`$('photoBoardName').value='Existing QA';$('photoBoardName').dispatchEvent(new Event('input',{bubbles:true}))`);assert(!w.document.getElementById('photoUseExisting').hidden);assert.equal(e('photoSaveTarget()'),null);
 e(`$('photoUseExisting').click()`);assert.equal(e('photoSaveTarget().id'),id);assert.equal(w.document.getElementById('ocrImportImagesBtn').textContent,'Update Existing QA');
 const top=[8,1,5,3,2,9,6,0,7,4],left=[2,0,1,3,7,4,6,8,5,9];w.__top=top;w.__left=left;
 e(`$('photoNumberMode').value='keep';$('photoTopNumbers').value=__top.join(' ');$('photoLeftNumbers').value=__left.join(' ');$('photoNumbersConfirmed').checked=true;renderPhotoNumbers()`);assert(w.document.getElementById('photoNumbersConfirmed').checked);
 // A 25-square photo cannot replace a selected 100-square board.
 e('ocrState.review=Array(25).fill(true)');await e('importGridAsImages()');assert.match(w.document.getElementById('photoImportMessage').textContent,/different sizes/);assert.equal(e('getSaved().length'),1);
 e('ocrState.review=Array(100).fill(true)');await e('importGridAsImages()');assert.equal(e('getSaved().length'),1);assert.equal(e('activeSaved().id'),id);assert.equal(e('activeSaved().claimed'),100);assert(e('activeSaved().locked'));assert.deepEqual(Array.from(e('topNums')),top);assert.deepEqual(Array.from(e('leftNums')),left);assert.equal(e('matchupAxes().top'),'Rams');assert.equal(e('matchupAxes().left'),'Chiefs');assert.equal(h.requests.length,initialRequests);
 // Other saved records remain independent and web editions cannot select an overwrite.
 e(`$('photoSaveTarget').value=__id;EDITION.localOnly=false`);assert.equal(e('photoSaveTarget()'),null);
 console.log('PASS photo flow: prefilled details, no repeated team scan, immediate error clearing, explicit local update, stable identity, size guard, all 100 images and original axes, no duplicate saved board');
 contexts.forEach(d=>d.window.close());
})().catch(err=>{console.error(err);contexts.forEach(d=>d.window.close());process.exit(1)});
