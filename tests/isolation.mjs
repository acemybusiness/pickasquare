import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import pick from '../dist/server/index.js';
import { database } from './sqlite-d1.mjs';

const bobDirectory = resolve(process.argv[2] || '.test-work/bob');
const {default:bob} = await import(pathToFileURL(resolve(bobDirectory, 'server/index.js')));
const pickOrigin = 'https://pick-a-square.test';
const bobOrigin = 'https://bobs-square-app.test';
const pickDb = database(), bobDb = database();
const config=JSON.parse(await readFile('editions/pick-a-square.json','utf8'));
const slug=config.slug,bobSlug='bobs-square-app';
const ownerKey='a'.repeat(64),foreignKey='c'.repeat(64);
const pickToken = slug+'_'+'b'.repeat(32);
const bobToken = bobSlug+'_'+'b'.repeat(32);
const pickFetch = request => pick.fetch(request, {DB:pickDb});
const bobFetch = request => bob.fetch(request, {DB:bobDb});
const p = (path, data, headers) => call(pickFetch,pickOrigin,path,data,{'X-Board-Creator':ownerKey,...headers});
const b = (path, data, headers) => call(bobFetch, bobOrigin, path, data, headers);

async function call(run, origin, path, data, headers) {
  const response = await run(new Request(origin+path, data ? {
    method:'POST', body:JSON.stringify(data), headers
  } : {headers}));
  assert.equal(response.status, 200);
  return response.json();
}
const boardPath = token => '/api/boards?action=board&token='+token;
const post = '/api/boards';
const newBoard = token => ({
  action:'saveBoard',
  board:{
    boardId:'fixture-1', gameName:'Isolation fixture', shareCode:'ISOA23',shareToken:token,
    board:Array.from({length:100},(_,i)=>({slot:i+1,imgRef:i===8?'fixture-tile':null}))
  }
});
assert.equal((await p('/api/boards?action=health')).edition, slug);
assert.equal((await b('/api/boards?action=health')).edition, bobSlug);
assert.equal((await call(pickFetch,pickOrigin,post,newBoard(pickToken))).error,'CREATOR_ACCESS_REQUIRED');
const created = await p(post,newBoard(pickToken)); assert.equal(created.ok,true,JSON.stringify(created));
assert.equal((await b(boardPath('ISOA23'))).error, 'BOARD_NOT_FOUND');
assert.equal((await b(boardPath(pickToken))).error, 'BOARD_NOT_FOUND');
assert.equal((await b(post,newBoard(pickToken))).error, 'BOARD_TOKEN_OUTSIDE_EDITION');
assert.equal((await p(post,newBoard(bobToken))).error, 'BOARD_TOKEN_OUTSIDE_EDITION');
assert.equal((await b(post,newBoard(bobToken))).ok, true);
assert.equal((await p(post,newBoard(pickToken),{'X-Board-Creator':foreignKey})).error,'CREATOR_ACCESS_REQUIRED');
assert.equal((await p(post,{action:'deleteBoard',token:pickToken},{'X-Board-Creator':foreignKey})).error,'CREATOR_ACCESS_REQUIRED');
const hockey = newBoard(pickToken);
hockey.board.sport = 'hockey';
hockey.board.sportUpdated = '2026-12-07T22:00:00.000Z';
assert.equal((await p(post,hockey)).board.sport,'hockey');
assert.equal((await p(post,newBoard(pickToken))).board.sport,'hockey');
assert.equal((await p(post,{...hockey,board:{...hockey.board,sport:'soccer',sportUpdated:'2026-12-07T21:00:00.000Z'}})).board.sport,'hockey');
assert.equal((await p(boardPath(config.creatorAccess?pickToken:'ISOA23'))).board.shareToken, pickToken);
assert.equal((await p(boardPath(config.creatorAccess?pickToken:'ISOA23'))).board.sport,'hockey');
assert.equal((await b(boardPath('ISOA23'))).board.sport,'football');
assert.equal((await b(boardPath('ISOA23'))).board.shareToken, bobToken);
assert.equal((await p(post,newBoard(pickToken),{Origin:bobOrigin})).error,'ORIGIN_NOT_ALLOWED');
const claim = (name, key) => ({
  action:'claimSquares', token:pickToken, playerName:name, playerColor:'#ffffff',
  requestId:key, claimKey:key.repeat(4),squareIndexes:[3,4]
});
const claims = [claim('Alpha','alpha'),claim('Beta','beta')];
const pair = await Promise.all(claims.map(item=>p(post,item)));
assert.equal(pair.filter(x=>x.ok).length,1);
assert.equal(pair.find(x=>!x.ok).error,'SQUARE_ALREADY_CLAIMED');
const winner = claims[pair.findIndex(x=>x.ok)];
assert.equal((await p(post,winner)).repeated,true);
assert.equal((await b(boardPath(bobToken))).board.board[3].player,null);
const read = await p(boardPath(pickToken));
assert.equal(read.board.board[3].player,winner.playerName);
assert(!JSON.stringify(read).includes('_claimHash'));
assert.equal((await p(post,{
  ...winner,action:'releaseSquares',claimRequestId:winner.requestId
})).ok,true);
assert.equal((await p(boardPath(pickToken))).board.board[3].player,null);
const tile = {id:'fixture-tile',data:'data:image/jpeg;base64,/9j/2Q=='};
assert.equal((await p(post,{action:'savePhotoTiles',token:pickToken,tiles:[tile]})).ok,true);
assert.deepEqual((await p('/api/boards?action=photoTiles&token='+pickToken)).tiles,[tile]);
assert.deepEqual((await b('/api/boards?action=photoTiles&token='+bobToken)).tiles,[]);
const html = await (await pickFetch(new Request(pickOrigin+'/index.html?api='+bobOrigin))).text();
const bobHtml = await (await bobFetch(new Request(bobOrigin+'/shared.html'))).text();
assert.equal(html,await (await pickFetch(new Request(pickOrigin+'/shared.html'))).text());
assert.match(bobHtml,/Bob’s Square App/);
assert.match(bobHtml,/#7da7ff/);
assert(!html.includes('matts.acemybusiness.app') && !html.includes('script.google.com'));
assert(!html.includes("get('api')"));
assert.match(html,/return DEFAULT_BACKEND/);
assert.match(html,/EDITION.slug\+':boards-v1'/);
assert.match(html,/EDITION.slug\+':current-v1'/);
for (const [run, origin, name] of [[pickFetch,pickOrigin,slug],[bobFetch,bobOrigin,bobSlug]]) {
  const manifest = await call(run,origin,'/manifest.webmanifest');
  assert.equal(manifest.id,'/'+name);
  const sw = await (await run(new Request(origin+'/sw.js'))).text();
  assert(sw.includes(name+':shell:'));
  assert(sw.includes("url.pathname.startsWith('/api/')"));
}
const readConfig = async directory => JSON.parse(await readFile(directory+'/capacitor.config.json','utf8'));
assert.equal((await readConfig('dist')).appId,config.androidId);
assert.equal((await readConfig(bobDirectory)).appId,'com.samanthasapps.bobssquare');
assert.equal((await p(post,{action:'deleteBoard',token:pickToken})).deleted,true);
assert.equal((await b(boardPath(bobToken))).ok,true);
console.log('PASS independent editions, browser identifiers, links, database writes, concurrent claims, retry, undo, photo tiles and deletion');
