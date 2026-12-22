/**
 * Squares — Live Google Backend v4.5.0
 * Compatible with MSA v4.5.0 and existing batch-claim clients.
 *
 * Preserves the existing Boards, Picks, and Share_Links sheet structure.
 * Supports JSON POST, form POST, JSON reads, and JSONP public-board reads.
 */
const APP_VERSION=edition.version;
const BACKEND_VERSION=edition.version;
const PUBLIC_BOARD_URL=origin+'/shared.html?board=';
const FALLBACK_SPREADSHEET_ID=''; // Configure MASTER_SPREADSHEET_ID in Script Properties.
const SHEETS={
  Boards:['Board ID','Game Name','Status','Cost','Board JSON','Public Token','Public Path','Created At','Updated At','Owner','Final','Claimed Count','Metadata JSON'],
  Picks:['Pick ID','Board ID','Square Index','Player Name','Player Color','Action','Claimed At','Source','Request ID','Active'],
  Share_Links:['Board ID','Public Token','Public Path','Enabled','Expires At','Created At','Updated At','Views','Last Access','Notes'],
  Photo_Tiles:['Board ID','Photo Ref','JPEG Data','Updated At'],
  Deleted_Boards:['Board ID','Game Name','Status','Cost','Board JSON','Public Token','Public Path','Created At','Updated At','Owner','Final','Claimed Count','Deleted At','Deleted By','Metadata JSON']
};

function doGet(e){
  try{
    const p=(e&&e.parameter)||{};
    const action=String(p.action||'health');
    let payload;
    if(action==='health'||action==='ping'){
      payload={ok:true,service:"Squares Live Backend",appVersion:APP_VERSION,version:BACKEND_VERSION,capabilities:['claimSquares','releaseSquares','uniqueNames','uniqueColors','metadata','photoTiles']};
    }else if(action==='playerPicks'){
      payload=playerPicksObject_(String(p.token||''),String(p.name||''));
    }else if(action==='photoTiles'){
      payload=getPhotoTilesObject_(String(p.token||''));
    }else if(action==='board'){
      payload=getPublicBoardObject_(String(p.token||''));
    }else{
      payload={ok:false,error:'UNKNOWN_ACTION',appVersion:APP_VERSION,version:BACKEND_VERSION};
    }
    return json_(payload);
  }catch(err){
    return json_({ok:false,error:String(err),appVersion:APP_VERSION,version:BACKEND_VERSION});
  }
}

function doPost(e){
  try{
    const b=parseRequestBody_(e);
    const action=String(b.action||'');
    if(action==='saveBoard'){
      const incoming=b.board&&typeof b.board==='object'?b.board:{};
      const board=Object.assign({},incoming,{
        owner:b.owner||incoming.owner||'Owner',
        publicPath:b.publicPath||incoming.publicPath||''
      });
      return json_(saveBoardObject_(board));
    }
    if(action==='claimSquares'||action==='claimSquare'){if(action==='claimSquare')b.squareIndexes=[b.squareIndex];return json_(claimSquaresObject_(b));}
    if(action==='savePhotoTiles')return json_(savePhotoTilesObject_(b));
    if(action==='releaseSquares')return json_(releaseSquaresObject_(b));
    if(action==='listBoards')return json_(listBoardsObject_(b.owner||''));
    if(action==='deleteBoard')return json_(deleteBoardObject_(b));
    return json_({ok:false,error:'UNKNOWN_ACTION',appVersion:APP_VERSION,version:BACKEND_VERSION});
  }catch(err){
    return json_({ok:false,error:String(err),appVersion:APP_VERSION,version:BACKEND_VERSION});
  }
}

function parseRequestBody_(e){
  let body={};
  const raw=(e&&e.postData&&e.postData.contents)||'';
  if(raw){
    try{body=JSON.parse(raw);}catch(_){body={};}
  }
  if(!body.action&&e&&e.parameter){
    const p=e.parameter;
    let board={};
    if(p.board){
      try{board=JSON.parse(String(p.board));}catch(_){board={};}
    }
    body={
      action:String(p.action||''),
      board:board,
      token:String(p.token||''),
      playerName:String(p.playerName||''),
      playerColor:String(p.playerColor||''),
      requestId:String(p.requestId||''),
      squareIndexes:parseIndexes_(p.squareIndexes),
      owner:String(p.owner||''),
      publicPath:String(p.publicPath||''),
      boardId:String(p.boardId||''),
      deletedBy:String(p.deletedBy||''),
      claimKey:String(p.claimKey||''),claimRequestId:String(p.claimRequestId||''),squareIndex:p.squareIndex
    };
  }
  return body;
}

function setupSquareBackend(){
  const ss=ss_();
  Object.keys(SHEETS).forEach(name=>{
    let sh=ss.getSheetByName(name);
    if(!sh)sh=ss.insertSheet(name);
    ensureHeaders_(sh,SHEETS[name]);
  });
  return {ok:true,sheets:Object.keys(SHEETS),appVersion:APP_VERSION,version:BACKEND_VERSION};
}

function ensureHeaders_(sh,headers){
  if(sh.getLastRow()===0){
    sh.getRange(1,1,1,headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    return;
  }
  const current=sh.getRange(1,1,1,Math.max(sh.getLastColumn(),headers.length)).getValues()[0];
  for(let i=0;i<headers.length;i++){
    if(!current[i])sh.getRange(1,i+1).setValue(headers[i]);
  }
  sh.setFrozenRows(1);
}

function saveBoard_(b){return json_(saveBoardObject_(b));}
function saveBoardObject_(b){
  if(!b.boardId||!b.shareToken)throw new Error('boardId and shareToken required');
  if(!validBoardCells_(b.board))throw new Error('INVALID_BOARD');
  const name=String(b.gameName||b.eventName||(b.teamA&&b.teamB?String(b.teamA).trim()+' vs '+String(b.teamB).trim():'Football')).trim();if(!name)throw new Error('EVENT_OR_TEAMS_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    setupSquareBackend();const sh=ss_().getSheetByName('Boards');
    const row=findRow_(sh,1,b.boardId),tokenRow=findRow_(sh,6,b.shareToken);
    if(tokenRow&&tokenRow!==row)throw new Error('BOARD_TOKEN_IN_USE');
    const all=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,13).getValues():[];
    if(all.some((r,i)=>i+2!==row&&(!(typeof edition!=="undefined"&&edition.creatorAccess)||r[9]===b.owner)&&boardNameKey_(r[1])===boardNameKey_(name)))throw new Error('DUPLICATE_BOARD_NAME');
    if(b.shareCode && all.some((r,i)=>i+2!==row && (!(typeof edition!=="undefined"&&edition.creatorAccess)||r[9]===b.owner) && String(safeParse_(r[12],{}).shareCode||'').toUpperCase()===String(b.shareCode).toUpperCase()))throw new Error('SHARE_CODE_IN_USE');
    const prior=row?sh.getRange(row,1,1,13).getValues()[0]:null;
    if(prior&&String(prior[5])!==String(b.shareToken))throw new Error('BOARD_ID_IN_USE');
    if(prior&&safeParse_(prior[4],[]).length!==b.board.length)throw new Error('BOARD_SIZE_CANNOT_CHANGE');
    if(prior&&isLockedValues_(prior)){
      const meta=safeParse_(prior[12],{}),oldBoard=safeParse_(prior[4],[]);
      const matches=oldBoard.length===b.board.length&&b.board.every((c,i)=>String(c&&c.player||'')===String(oldBoard[i]&&oldBoard[i].player||'')&&String(c&&c.imgRef||'')===String(oldBoard[i]&&oldBoard[i].imgRef||''));
      if(matches){
        const nextMeta=Object.assign({},meta,newerSport_(meta,b),newerMatchup_(meta,b),newerGameCheck_(meta,b));
        if(validNumbers_(meta.topNums).length!==10&&validNumbers_(b.topNums).length===10&&validNumbers_(b.leftNums).length===10)Object.assign(nextMeta,{topNums:validNumbers_(b.topNums),leftNums:validNumbers_(b.leftNums),gameDate:b.gameDate||'',shareCode:b.shareCode||'',locked:true,lockedAt:meta.lockedAt||b.lockedAt||null});
        if(JSON.stringify(meta)!==JSON.stringify(nextMeta)){prior[12]=JSON.stringify(nextMeta);sh.getRange(row,13).setValue(prior[12]);}
      }
      return {ok:true,board:boardResponse_(prior),boardId:b.boardId,unchanged:true,version:BACKEND_VERSION};
    }
    const previous=prior?safeParse_(prior[4],[]):[];
    const board=normalizeBoardColors_(b.board.map((c,i)=>mergeSavedCell_(previous[i],c,i)),previous);
    const now=new Date(),claimed=board.filter(isClaimed_).length,final=!!(b.locked||b.final);
    if(final&&claimed!==board.length)throw new Error('CANNOT_LOCK_INCOMPLETE_BOARD');
    const previousMeta=prior?safeParse_(prior[12],{}):{};
    const meta=Object.assign({},previousMeta,newerMatchup_(previousMeta,b),newerGameCheck_(previousMeta,b),newerSport_(previousMeta,b),newerGameType_(previousMeta,b),newerWinnerRule_(previousMeta,b), {scoreGameDate:b.scoreGameDate||'',eventName:b.eventName!==undefined?(String(b.eventName).trim()||'Football'):(b.gameName?name:'Football'),gameDate:b.gameDate||'',shareCode:b.shareCode||'',topNums:validNumbers_(b.topNums),leftNums:validNumbers_(b.leftNums),locked:final,lockedAt:final?(b.lockedAt||now.toISOString()):null});
    if(final&&(meta.topNums.length!==10||meta.leftNums.length!==10))throw new Error('NUMBER_ROWS_REQUIRED');
    const path=String(b.publicPath||PUBLIC_BOARD_URL+encodeURIComponent(b.shareToken));
    const values=[String(b.boardId),name,final?'LOCKED':'OPEN',Math.max(0,Number(b.cost)||0),JSON.stringify(board),String(b.shareToken),path,prior?prior[7]:(b.createdAt||now),now,b.owner||'Owner',final,claimed,JSON.stringify(meta)];
    if(row)sh.getRange(row,1,1,13).setValues([values]);else sh.appendRow(values);
    upsertShare_(b.boardId,b.shareToken,path,now);
    return {ok:true,boardId:b.boardId,shareToken:b.shareToken,publicPath:path,claimedCount:claimed,operation:row?'update':'create',board:boardResponse_(values),version:BACKEND_VERSION};
  }finally{lock.releaseLock()}
}

function getPublicBoard_(token){return json_(getPublicBoardObject_(token));}
function getPublicBoardObject_(token){
  if(!token)return {ok:false,error:'TOKEN_REQUIRED',appVersion:APP_VERSION,version:BACKEND_VERSION};
  const sh=runtimeSheet_('Boards');
  const row=findBoardRow_(sh,token);
  if(!row)return {ok:false,error:'BOARD_NOT_FOUND',appVersion:APP_VERSION,version:BACKEND_VERSION};
  const v=sh.getRange(row,1,1,13).getValues()[0];
  if(String(v[2]).toUpperCase()==='CLOSED')return {ok:false,error:'BOARD_CLOSED',appVersion:APP_VERSION,version:BACKEND_VERSION};
  return {ok:true,board:boardResponse_(v),appVersion:APP_VERSION,version:BACKEND_VERSION};
}

function claimSquares_(b){return json_(claimSquaresObject_(b));}
function claimSquaresObject_(b){
  const token=String(b.token||''),name=String(b.playerName||'').trim(),requestId=String(b.requestId||'');
  const indexes=normalizeIndexes_(b.squareIndexes);
  if(!token||!name||!requestId||!indexes.length||indexes.some(i=>i<0||i>99))throw new Error('INVALID_PICK');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=runtimeSheet_('Boards'),row=findBoardRow_(sh,token);
    if(!row)throw new Error('BOARD_NOT_FOUND');
    const v=sh.getRange(row,1,1,13).getValues()[0];
    const board=normalizeBoardColors_(safeParse_(v[4],[]));if(!validBoardCells_(board))throw new Error('INVALID_BOARD');
    if(indexes.some(i=>i>=board.length))throw new Error('SQUARE_OUTSIDE_BOARD');
    const claimHash=b.claimKey?keyHash_(b.claimKey):'',conflicts=[],available=[];
    indexes.forEach(i=>{const c=board[i]||{};
      if(isClaimed_(c)){if(c.claimRequestId!==requestId||c.player!==name||(c._claimHash||'')!==claimHash)conflicts.push(i)}else available.push(i);
    });
    if(isLockedValues_(v)||String(v[2]).toUpperCase()!=='OPEN'){
      if(!available.length&&!conflicts.length&&claimHash)return {ok:true,claimed:indexes,claimedCount:v[11],boardFull:v[11]===board.length,undoSupported:false,repeated:true,board:boardResponse_(v),version:BACKEND_VERSION};
      throw new Error('BOARD_NOT_OPEN');
    }
    if(conflicts.length)return {ok:false,error:'SQUARE_ALREADY_CLAIMED',conflicts};
    const now=new Date();
    const color=choosePlayerColor_(board,name,b.playerColor);
    available.forEach(i=>{board[i]={slot:i+1,player:name,color,time:now.toISOString(),claimRequestId:requestId,_claimHash:claimHash}});
    appendPicks_(v[0],available,name,color,requestId,now);
    v[4]=JSON.stringify(board);v[8]=now;v[11]=board.filter(isClaimed_).length;
    const full=v[11]===board.length;
    if(full){
      const meta=safeParse_(v[12],{});
      if(!validNumbers_(meta.topNums).length||!validNumbers_(meta.leftNums).length){
        meta.topNums=drawBoardDigits_();meta.leftNums=drawBoardDigits_();
      }
      meta.locked=true;meta.lockedAt=now.toISOString();
      v[2]='LOCKED';v[10]=true;v[12]=JSON.stringify(meta);
    }
    sh.getRange(row,1,1,13).setValues([v]);
    if(typeof SpreadsheetApp.flush==='function')SpreadsheetApp.flush();
    return {ok:true,claimed:indexes,claimedCount:v[11],boardFull:full,undoSupported:!full&&!!claimHash,repeated:!available.length,board:boardResponse_(v),version:BACKEND_VERSION};
  }finally{lock.releaseLock()}
}
function releaseSquaresObject_(b){
  const indexes=normalizeIndexes_(b.squareIndexes),claimId=String(b.claimRequestId||''),name=String(b.playerName||'').trim();
  if(!b.token||!b.claimKey||!claimId||!name||!indexes.length||indexes.some(i=>i<0||i>99))throw new Error('INVALID_UNDO');
  const hash=keyHash_(b.claimKey),lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=runtimeSheet_('Boards'),row=findBoardRow_(sh,String(b.token));if(!row)throw new Error('BOARD_NOT_FOUND');
    const v=sh.getRange(row,1,1,13).getValues()[0];if(isLockedValues_(v)||String(v[2]).toUpperCase()!=='OPEN')throw new Error('BOARD_NOT_OPEN');
    const board=safeParse_(v[4],[]);if(!validBoardCells_(board))throw new Error('INVALID_BOARD');
    if(indexes.some(i=>i>=board.length))throw new Error('SQUARE_OUTSIDE_BOARD');
    if(indexes.some(i=>{const c=board[i]||{};return !(c.cleared&&c.releasedClaimRequestId===claimId&&c._releasedHash===hash)&&!(c.player===name&&c.claimRequestId===claimId&&c._claimHash===hash)}))throw new Error('UNDO_CONFLICT');
    const now=new Date();indexes.forEach(i=>{board[i]={slot:i+1,player:null,color:null,imgRef:null,time:now.toISOString(),cleared:true,clearedPlayer:name,releasedClaimRequestId:claimId,_releasedHash:hash}});
    const meta=safeParse_(v[12],{});meta.topNums=[];meta.leftNums=[];meta.locked=false;
    v[4]=JSON.stringify(board);v[8]=now;v[11]=board.filter(isClaimed_).length;v[12]=JSON.stringify(meta);sh.getRange(row,1,1,13).setValues([v]);
    const picks=ss_().getSheetByName('Picks');if(picks.getLastRow()>1){const rows=picks.getRange(2,1,picks.getLastRow()-1,10).getValues();let changed=false;rows.forEach(r=>{if(String(r[1])===String(v[0])&&String(r[8])===claimId&&indexes.includes(Number(r[2]))){r[9]='NO';changed=true}});if(changed)picks.getRange(2,1,rows.length,10).setValues(rows)}
    if(typeof SpreadsheetApp.flush==='function')SpreadsheetApp.flush();
    return {ok:true,released:indexes,board:boardResponse_(v),version:BACKEND_VERSION};
  }finally{lock.releaseLock()}
}

function listBoards_(owner){return json_(listBoardsObject_(owner));}
function listBoardsObject_(owner){
  setupSquareBackend();
  const sh=ss_().getSheetByName('Boards');
  if(sh.getLastRow()<2)return {ok:true,boards:[],appVersion:APP_VERSION,version:BACKEND_VERSION};
  const rows=sh.getRange(2,1,sh.getLastRow()-1,12).getValues();
  const out=rows.filter(r=>!owner||String(r[9])===String(owner)).map(r=>({boardId:r[0],gameName:r[1],status:r[2],cost:r[3],shareToken:r[5],publicPath:r[6],updatedAt:r[8],final:!!r[10],claimedCount:Number(r[11]||0)}));
  return {ok:true,boards:out,appVersion:APP_VERSION,version:BACKEND_VERSION};
}

function deleteBoard_(b){return json_(deleteBoardObject_(b));}
function deleteBoardObject_(b){
  const boardId=String((b&&b.boardId)||'').trim();
  const token=String((b&&b.token)||'').trim();
  if(!boardId&&!token)throw new Error('boardId or token required');
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try{
    setupSquareBackend();
    const ss=ss_();
    const boards=ss.getSheetByName('Boards');
    let row=boardId?findRow_(boards,1,boardId):0;
    if(!row&&token)row=findRow_(boards,6,token);
    if(!row){
      return {ok:true,deleted:false,alreadyDeleted:true,boardId:boardId,appVersion:APP_VERSION,version:BACKEND_VERSION};
    }
    const fullValues=boards.getRange(row,1,1,13).getValues()[0];
    const values=fullValues.slice(0,12);
    const actualBoardId=String(values[0]);
    const actualToken=String(values[5]);
    const now=new Date();
    const deletedBy=String((b&&b.deletedBy)||'Owner');
    ss.getSheetByName('Deleted_Boards').appendRow(values.concat([now,deletedBy,fullValues[12]||'']));
    boards.deleteRow(row);

    const shares=ss.getSheetByName('Share_Links');
    const shareRow=actualToken?findRow_(shares,2,actualToken):findRow_(shares,1,actualBoardId);
    if(shareRow){
      shares.getRange(shareRow,4).setValue('NO');
      shares.getRange(shareRow,7).setValue(now);
      shares.getRange(shareRow,10).setValue('Deleted by '+deletedBy+'; recoverable in Deleted_Boards');
    }

    const picks=ss.getSheetByName('Picks');
    if(picks.getLastRow()>=2){
      const pickRows=picks.getRange(2,1,picks.getLastRow()-1,10).getValues();
      let changed=false;
      pickRows.forEach(r=>{
        if(String(r[1])===actualBoardId&&String(r[9]).toUpperCase()!=='NO'){
          r[9]='NO';
          changed=true;
        }
      });
      if(changed)picks.getRange(2,1,pickRows.length,10).setValues(pickRows);
    }
    return {ok:true,deleted:true,archived:true,boardId:actualBoardId,shareToken:actualToken,appVersion:APP_VERSION,version:BACKEND_VERSION};
  }finally{
    lock.releaseLock();
  }
}

function canonicalColor_(value){
  let color=String(value||'').trim().toLowerCase();
  if(/^#[0-9a-f]{3}$/.test(color))color='#'+color.slice(1).split('').map(c=>c+c).join('');
  return /^#[0-9a-f]{6}$/.test(color)?color:null;
}
function unusedPlayerColor_(used,requested){
  const desired=canonicalColor_(requested)||'#219a12';if(!used.has(desired))return desired;
  const palette=['#1d74d8','#e53935','#8e44ad','#f39c12','#008b8b','#d81b60','#607d8b','#6d4c41','#b0a000','#5e35b1','#00a8b5','#ef6c00','#0277bd','#7cb342','#c62828','#ad1457','#00695c','#3949ab','#c0ca33','#ff7043','#546e7a','#039be5','#8d6e63','#43a047','#fbc02d','#26a69a','#ab47bc','#7e57c2'];
  for(const color of palette)if(!used.has(color))return color;
  for(let i=1;i<=101;i++){const color='#'+((i*0x9e3779)&0xffffff).toString(16).padStart(6,'0');if(!used.has(color))return color}
  throw new Error('PLAYER_COLORS_EXHAUSTED');
}
function choosePlayerColor_(board,name,requested){
  const key=String(name||'').trim().toLowerCase();
  const existing=board.find(c=>c&&String(c.player||'').trim().toLowerCase()===key);
  if(existing)return canonicalColor_(existing.color)||'#219a12';
  return unusedPlayerColor_(new Set(board.filter(c=>c&&c.player).map(c=>canonicalColor_(c.color)).filter(Boolean)),requested);
}
function normalizeBoardColors_(board,previous=[]){
  const names=new Set(board.filter(c=>c&&c.player).map(c=>String(c.player).trim().toLowerCase()));
  const assigned=new Map(),used=new Set();
  for(const c of previous.concat(board)){
    const key=String(c&&c.player||'').trim().toLowerCase();if(!key||!names.has(key)||assigned.has(key))continue;
    const color=unusedPlayerColor_(used,c.color);assigned.set(key,color);used.add(color);
  }
  return board.map(c=>c&&c.player?Object.assign({},c,{color:assigned.get(String(c.player).trim().toLowerCase())}):c);
}

function boardResponse_(v){
  const meta=safeParse_(v[12],{}),board=safeParse_(v[4],[]).map(c=>{const out=Object.assign({},c);delete out._claimHash;delete out._releasedHash;return out});
  return {boardId:v[0],gameName:v[1],status:v[2],cost:v[3],board,shareToken:v[5],publicPath:v[6],final:!!v[10],locked:isLockedValues_(v),claimedCount:Number(v[11]||0),claimed:Number(v[11]||0),updated:v[8],winnerRule:meta.winnerRule||'',winnerRuleUpdated:meta.winnerRuleUpdated||'',gameType:meta.gameType||(/^5\s*(?:sq|squares?)\b/i.test(v[1])?'five-sq':'standard'),gameTypeUpdated:meta.gameTypeUpdated||'',sport:meta.sport||'football',sportUpdated:meta.sportUpdated||'',gameCheck:meta.sport==='other'?null:meta.gameCheck||null,scoreGameDate:meta.scoreGameDate||'',eventName:meta.eventName!==undefined?meta.eventName:v[1],teamA:meta.teamA||'',teamB:meta.teamB||'',teamAEdge:meta.teamAEdge==='left'?'left':'top',gameLeague:meta.gameLeague||'',matchupUpdated:meta.matchupUpdated||'',gameDate:meta.gameDate||'',shareCode:meta.shareCode||'',topNums:validNumbers_(meta.topNums),leftNums:validNumbers_(meta.leftNums),lockedAt:meta.lockedAt||null};
}
function boardNameKey_(name){return String(name||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')}
function isClaimed_(c){return !!(c&&(c.player||c.img||c.imgRef))}
function isLockedValues_(v){return !!v[10]||String(v[2]).toUpperCase()==='LOCKED'||!!safeParse_(v[12],{}).locked}
function validBoardCells_(cells){return Array.isArray(cells)&&[25,100].includes(cells.length)}
function drawBoardDigits_(){
  const digits=[0,1,2,3,4,5,6,7,8,9];
  for(let i=digits.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [digits[i],digits[j]]=[digits[j],digits[i]];
  }
  return digits;
}
function validNumbers_(a){return Array.isArray(a)&&a.length===10&&a.every(n=>Number.isInteger(+n)&&+n>=0&&+n<10)&&new Set(a.map(Number)).size===10?a.map(Number):[]}
function keyHash_(){return claimHash;}
function findBoardRow_(sh,token){
  const row=findRow_(sh,6,token);if(row)return row;
  if(sh.getLastRow()<2)return 0;const rows=sh.getRange(2,1,sh.getLastRow()-1,13).getValues();
  const at=rows.findIndex(r=>String(safeParse_(r[12],{}).shareCode||'').toUpperCase()===String(token).toUpperCase());return at<0?0:at+2;
}
function mergeSavedCell_(prior,incoming,i){
  const raw=incoming||{},r={slot:i+1,player:raw.player?String(raw.player):null,color:raw.color||null,imgRef:raw.imgRef||null,time:raw.time||null};
  if(raw.cleared){r.cleared=true;r.clearedPlayer=raw.clearedPlayer||null}if(raw.img)r.img=raw.img;
  if(!prior)return r;const l=prior,lt=new Date(l.time||0).getTime()||0,rt=new Date(r.time||0).getTime()||0;
  if(l.imgRef)return l;
  if(l.player){if(r.player){if(r.player===l.player)return l;return lt&&rt&&rt<lt?r:l}if(r.cleared&&r.clearedPlayer===l.player&&rt>lt)return r;return l}
  if(l.cleared){if(r.player)return r.player===l.clearedPlayer&&!(rt>lt)?l:r;if(r.imgRef)return rt>lt?r:l;return r.cleared&&rt>lt?r:l}
  return isClaimed_(r)||r.cleared?r:l;
}

function appendPicks_(boardId,indexes,name,color,requestId,now){
  if(!indexes.length)return;
  const sh=runtimeSheet_('Picks'),rows=indexes.map(i=>['PICK-'+Utilities.getUuid().slice(0,8).toUpperCase(),boardId,i,name,color,'CLAIM',now,'PUBLIC_LINK',requestId,'YES']);
  sh.getRange(sh.getLastRow()+1,1,rows.length,10).setValues(rows);
}
function runtimeSheet_(name){
  let sheet=ss_().getSheetByName(name);
  if(!sheet){setupSquareBackend();sheet=ss_().getSheetByName(name)}
  return sheet;
}

function pickRequestExists_(boardId,index,requestId){
  if(!requestId)return false;
  const sh=ss_().getSheetByName('Picks');
  if(sh.getLastRow()<2)return false;
  const rows=sh.getRange(2,1,sh.getLastRow()-1,10).getValues();
  return rows.some(r=>String(r[1])===String(boardId)&&Number(r[2])===Number(index)&&String(r[8])===String(requestId)&&String(r[9]).toUpperCase()!=='NO');
}

function upsertShare_(boardId,token,path,now){
  const sh=ss_().getSheetByName('Share_Links');
  const row=findRow_(sh,2,token);
  if(row){
    sh.getRange(row,1).setValue(boardId);
    sh.getRange(row,3).setValue(path);
    sh.getRange(row,4).setValue('YES');
    sh.getRange(row,7).setValue(now);
  }else{
    sh.appendRow([boardId,token,path,'YES','',now,now,0,'','']);
  }
}

function touchShare_(token){
  const sh=runtimeSheet_('Share_Links');
  const row=findRow_(sh,2,token);
  if(row){
    const enabled=String(sh.getRange(row,4).getValue()||'YES').toUpperCase();
    if(enabled==='NO')return;
    const views=Number(sh.getRange(row,8).getValue()||0)+1;
    sh.getRange(row,8).setValue(views);
    sh.getRange(row,9).setValue(new Date());
  }
}

function parseIndexes_(value){
  if(Array.isArray(value))return value;
  const text=String(value||'').trim();
  if(!text)return [];
  if(text.charAt(0)==='['){
    try{return JSON.parse(text);}catch(_){}
  }
  return text.split(',').filter(Boolean).map(Number);
}

function normalizeIndexes_(value){
  const indexes=parseIndexes_(value).map(Number).filter(Number.isFinite).map(Math.trunc);
  return indexes.filter((n,i,a)=>a.indexOf(n)===i);
}

function findRow_(sh,col,value){
  if(sh.getLastRow()<2)return 0;
  const vals=sh.getRange(2,col,sh.getLastRow()-1,1).getValues();
  for(let i=0;i<vals.length;i++)if(String(vals[i][0])===String(value))return i+2;
  return 0;
}

function safeParse_(s,fallback){try{return JSON.parse(String(s||''));}catch(_){return fallback;}}
let runtimeSpreadsheet_=null;
function ss_(){if(runtimeSpreadsheet_)return runtimeSpreadsheet_;const id=PropertiesService.getScriptProperties().getProperty('MASTER_SPREADSHEET_ID')||FALLBACK_SPREADSHEET_ID;return runtimeSpreadsheet_=SpreadsheetApp.openById(id);}
function json_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function respond_(o,callback){
  const cb=String(callback||'').trim();
  if(cb&&/^[A-Za-z_$][A-Za-z0-9_$\.]*$/.test(cb)){
    return ContentService.createTextOutput(cb+'('+JSON.stringify(o)+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(o);
}

// Photo bytes live in separate cells to stay below Sheets' per-cell limit.
// References are immutable and scoped to an existing board's shared token.
function getPhotoTilesObject_(token){
  setupSquareBackend();const boards=ss_().getSheetByName('Boards'),row=findBoardRow_(boards,token);
  if(!row)throw new Error('BOARD_NOT_FOUND');
  const v=boards.getRange(row,1,1,13).getValues()[0],refs=new Set(safeParse_(v[4],[]).map(c=>String(c&&c.imgRef||'')).filter(Boolean));
  const sh=ss_().getSheetByName('Photo_Tiles'),rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,4).getValues():[];
  return {ok:true,tiles:rows.filter(r=>String(r[0])===String(v[0])&&refs.has(String(r[1]))).map(r=>({id:String(r[1]),data:String(r[2])}))};
}
function savePhotoTilesObject_(b){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    setupSquareBackend();const boards=ss_().getSheetByName('Boards'),row=findBoardRow_(boards,String(b.token||''));
    if(!row)throw new Error('BOARD_NOT_FOUND');
    const v=boards.getRange(row,1,1,13).getValues()[0],refs=new Set(safeParse_(v[4],[]).map(c=>String(c&&c.imgRef||'')).filter(Boolean));
    if(!Array.isArray(b.tiles)||b.tiles.length>100)throw new Error('INVALID_PHOTO_TILES');
    const sh=ss_().getSheetByName('Photo_Tiles'),rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,4).getValues():[];
    const existing=new Set(rows.filter(r=>String(r[0])===String(v[0])).map(r=>String(r[1]))),next=[],seen=new Set();
    for(const tile of b.tiles){
      if(!tile||!refs.has(String(tile.id))||seen.has(String(tile.id)))throw new Error('PHOTO_REF_NOT_ON_BOARD');
      seen.add(String(tile.id));
      if(typeof tile.data!=='string'||tile.data.length>48000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(tile.data))throw new Error('INVALID_PHOTO_JPEG');
      if(!existing.has(String(tile.id)))next.push([v[0],String(tile.id),tile.data,new Date()]);
    }
    if(next.length)sh.getRange(sh.getLastRow()+1,1,next.length,4).setValues(next);
    return {ok:true,saved:next.length,refs:Array.from(seen)};
  }finally{lock.releaseLock()}
}

function newerSport_(prior,incoming){
  if(!['football','hockey','soccer','basketball','baseball','other'].includes(incoming.sport))return {};
  const previous=Date.parse(prior.sportUpdated)||0;
  const incomingTime=Date.parse(incoming.sportUpdated)||0;
  if(previous>incomingTime)return {};
  return {sport:incoming.sport,sportUpdated:incomingTime?new Date(incomingTime).toISOString():'',
    ...(incoming.sport!==(prior.sport||'football')?{gameCheck:null}:{})};
}

function newerMatchup_(prior,incoming){
  if(!Object.prototype.hasOwnProperty.call(incoming,'teamA')&&!Object.prototype.hasOwnProperty.call(incoming,'teamB'))return {};
  const before=new Date(prior.matchupUpdated||0).getTime()||0,after=new Date(incoming.matchupUpdated||0).getTime()||0;
  if(before>after)return {};
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim().slice(0,48);
  return {teamA:clean(incoming.teamA),teamB:clean(incoming.teamB),teamAEdge:incoming.teamAEdge==='left'?'left':'top',gameLeague:/^[a-z0-9.-]{1,50}$/.test(incoming.gameLeague||'')?incoming.gameLeague:(prior.gameLeague||''),...(Object.hasOwn(incoming,'gameDate')?{gameDate:String(incoming.gameDate||'').slice(0,10)}:{}),...(Object.hasOwn(incoming,'scoreGameDate')?{scoreGameDate:String(incoming.scoreGameDate||'').slice(0,10)}:{}),...(Object.hasOwn(incoming,'gameCheck')&&incoming.gameCheck===null?{gameCheck:null}:{}),matchupUpdated:incoming.matchupUpdated||''};
}

// Pick history is limited to the same board owner and excludes the current board.
function playerPicksObject_(token,name){
  setupSquareBackend();const sh=ss_().getSheetByName('Boards'),row=findBoardRow_(sh,token);if(!row)throw new Error('BOARD_NOT_FOUND');
  const current=sh.getRange(row,1,1,13).getValues()[0],key=String(name||'').trim().replace(/\s+/g,' ').toLowerCase();if(!key||key.length>80)return{ok:true,previous:null};
  const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,13).getValues():[];
  rows.sort((a,b)=>new Date(b[8]).getTime()-new Date(a[8]).getTime());
  const size=safeParse_(current[4],[]).length;
  for(const r of rows){if(String(r[0])===String(current[0])||String(r[9])!==String(current[9]))continue;const cells=safeParse_(r[4],[]);if(cells.length!==size)continue;const indices=cells.flatMap((c,i)=>String(c&&c.player||'').trim().replace(/\s+/g,' ').toLowerCase()===key?[i]:[]);if(indices.length)return{ok:true,previous:{name:String(name).trim(),title:String(r[1]),indices,color:cells[indices[0]].color||'',updated:String(r[8])}}}
  return{ok:true,previous:null};
}
/* ESPN summary adapter. Scores are cumulative; never infer missing plays. */
function sanitizeScoreChanges(rows){
  const seen=new Set();
  return (Array.isArray(rows)?rows:[]).slice(0,1000).filter(p=>{
    if(!p||typeof p.id!=='string'||!p.id||seen.has(p.id)||![p.a,p.b].every(n=>Number.isInteger(n)&&n>=0&&n<200))return false;
    seen.add(p.id);return true;
  }).map(p=>({id:p.id.slice(0,100),a:p.a,b:p.b,label:String(p.label||'Score change').slice(0,80),text:String(p.text||'').slice(0,300)}));
}

function newerGameCheck_(prior,incoming){
  const g=incoming&&incoming.gameCheck;if(!g||!/^\d+$/.test(String(g.eventId||''))||!Number.isFinite(Date.parse(g.checkedAt))||new Date(prior.gameCheck&&prior.gameCheck.checkedAt||0).getTime()>Date.parse(g.checkedAt))return{};
  const clean=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,48);
  const quarters=(Array.isArray(g.quarters)?g.quarters:[]).filter(q=>q&&/^(?:Q[1-4]|P[1-3]|H[12]|I[1-9][0-9]?|Final)$/.test(q.label)&&Number.isInteger(q.a)&&Number.isInteger(q.b)&&q.a>=0&&q.b>=0&&q.a<200&&q.b<200).slice(0,100).map(q=>({label:q.label,a:q.a,b:q.b}));
  return{scoreGameDate:String(incoming.scoreGameDate||g.requestedDate||'').slice(0,10),gameCheck:{eventId:String(g.eventId),teamA:clean(g.teamA),teamB:clean(g.teamB),name:String(g.name||'').slice(0,150),date:String(g.date||'').slice(0,40),requestedDate:String(g.requestedDate||'').slice(0,10),checkedAt:g.checkedAt,status:String(g.status||'').slice(0,100),source:'ESPN',sport:['football','basketball','hockey','baseball','soccer'].includes(g.sport)?g.sport:'football',league:/^[a-z0-9.-]{1,50}$/.test(g.league||'')?g.league:'nfl',quarters,scoreChanges:sanitizeScoreChanges(g.scoreChanges),scoreHistoryRule:g.scoreHistoryRule==='scoring-v2'?'scoring-v2':'',scoreHistoryStatus:String(g.scoreHistoryStatus||'Not checked').slice(0,200),scoreHistoryCheckedAt:Number.isFinite(Date.parse(g.scoreHistoryCheckedAt))?g.scoreHistoryCheckedAt:''}};
}


function newerGameType_(prior,incoming){if(!['standard','five-sq'].includes(incoming.gameType))return{};const old=Date.parse(prior.gameTypeUpdated)||0,now=Date.parse(incoming.gameTypeUpdated)||0;if(prior.gameType&&old>now)return{};return{gameType:incoming.gameType,gameTypeUpdated:incoming.gameTypeUpdated||''}}

function newerWinnerRule_(prior,incoming){if(!['quarters','half-final','every-score'].includes(incoming.winnerRule))return{};if((Date.parse(prior.winnerRuleUpdated)||0)>(Date.parse(incoming.winnerRuleUpdated)||0))return{};return{winnerRule:incoming.winnerRule,winnerRuleUpdated:incoming.winnerRuleUpdated||''}}
