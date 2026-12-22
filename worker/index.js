const rowQuery = `SELECT version, sheet, position, row_data
FROM board_revision LEFT JOIN board_rows ON 1 = 1
ORDER BY sheet, position`;

const json = payload => Response.json(payload, { headers: {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'} });

function app(request, sheets, body, claimHash) {
  const {origin, searchParams} = new URL(request.url);
  const parameter = Object.fromEntries(searchParams);
  const ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput(content) {
      return { setMimeType() { return JSON.parse(content); } };
    }
  };
  const spreadsheet = {
    getSheetByName(name) {
      return sheets.has(name) ? new Sheet(sheets.get(name)) : null;
    },
    insertSheet(name) {
      const rows = [];
      sheets.set(name, rows);
      return new Sheet(rows);
    }
  };
  const SpreadsheetApp = { openById: () => spreadsheet };
  const PropertiesService = { getScriptProperties: () => ({getProperty: () => ''}) };
  // The database transaction below is the lock. Each attempt gets a fresh snapshot.
  const LockService = { getScriptLock: () => ({waitLock() {}, releaseLock() {}}) };
  const Utilities = { getUuid: () => crypto.randomUUID() };

  /* BOARD_RULES */

  if(edition.creatorAccess && ['board','photoTiles'].includes(body?.action))return doGet({parameter:body});
  return body ? doPost({postData:{contents:JSON.stringify(body)}}) : doGet({parameter});
}

class Sheet {
  constructor(rows) { this.rows = rows; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return Math.max(0, ...this.rows.map(row => row.length)); }
  setFrozenRows() {}
  appendRow(row) { this.rows.push(row); }
  deleteRow(row) { this.rows.splice(row - 1, 1); }
  getRange(row, column, height = 1, width = 1) {
    const rows = this.rows;
    return {
      getValues() {
        return Array.from({length:height}, (_, y) =>
          Array.from({length:width}, (_, x) => rows[row+y-1]?.[column+x-1] ?? ''));
      },
      getValue() { return this.getValues()[0][0]; },
      setValues(values) {
        values.forEach((valuesRow, y) => {
          const target = rows[row+y-1] ??= [];
          valuesRow.forEach((value, x) => { target[column+x-1] = value; });
        });
      },
      setValue(value) { this.setValues([[value]]); }
    };
  }
}

function tokenInEdition(token) {
  return (typeof token === 'string' && token.startsWith(edition.slug+'_') &&
    /^[a-f0-9]{32}$/.test(token.slice(edition.slug.length+1))) || /^[A-Z2-9]{6}$/i.test(token ?? '');
}

async function readRequest(request, origin) {
  if (request.method === 'GET') return null;
  const limit=5_000_000,declared=request.headers.get('Content-Length');
  if(declared&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error('REQUEST_TOO_LARGE');
  let text='',total=0;
  const reader=request.body?.getReader(),decoder=new TextDecoder();
  if(reader)try{
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){void reader.cancel().catch(()=>{});throw Error('REQUEST_TOO_LARGE')}text+=decoder.decode(value,{stream:true})}
    text+=decoder.decode();
  }finally{reader.releaseLock()}
  let body;try{body=JSON.parse(text)}catch{throw Error('INVALID_REQUEST')}
  if (!body || Array.isArray(body) || typeof body.action !== 'string') throw Error('INVALID_REQUEST');
  if (body.action === 'saveBoard') {
    const board = body.board;
    if (!tokenInEdition(board?.shareToken) || !board.shareToken.startsWith(edition.slug+'_')) {
      throw Error('BOARD_TOKEN_OUTSIDE_EDITION');
    }
    if (text.length > 800_000) throw Error('BOARD_TOO_LARGE');
    if(edition.creatorAccess){
      const hex=board.shareToken.slice(edition.slug.length+1);
      const short=btoa(hex.match(/../g).map(byte=>String.fromCharCode(parseInt(byte,16))).join(''))
        .replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
      body.publicPath=(edition.pagesOrigin||origin)+'/#b='+short;
    }else{
      body.publicPath=origin+'/index.html?board='+encodeURIComponent(board.shareToken);
    }
  }
  return body;
}

function patchRows(before, after) {
  const changes = [];
  for (const [sheet, rows] of after) {
    const old = before.get(sheet) ?? [];
    for (let i = 0; i < Math.max(rows.length, old.length); i++) {
      const data = i < rows.length ? JSON.stringify(rows[i]) : null;
      if (data !== old[i]) changes.push([sheet,i,data]);
    }
  }
  return changes;
}

async function commit(db, revision, changes) {
  const queries = changes.map(([sheet, index, data]) => data === null
    ? db.prepare(`DELETE FROM board_rows WHERE sheet = ? AND position = ?
        AND (SELECT version FROM board_revision WHERE id = 1) = ?`).bind(sheet,index,revision)
    : db.prepare(`INSERT INTO board_rows (sheet, position, row_data)
        SELECT ?, ?, ? WHERE (SELECT version FROM board_revision WHERE id = 1) = ?
        ON CONFLICT (sheet, position) DO UPDATE SET row_data = excluded.row_data`).bind(sheet,index,data,revision));
  queries.push(db.prepare('UPDATE board_revision SET version = ? WHERE id = 1 AND version = ?')
    .bind(crypto.randomUUID(), revision));
  return (await db.batch(queries)).at(-1).meta.changes === 1;
}

async function creatorIdentity(request) {
  const key = request.headers.get('X-Board-Creator') ?? '';
  if (!/^[a-f0-9]{64}$/.test(key)) return '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}

function mayAccessBoard(action, token, body, rows, creator) {
  if (action === 'listBoards') return !!creator;
  const boards = rows.get('Boards') ?? [];
  if (action === 'saveBoard') {
    if (!creator || typeof body?.board?.boardId !== 'string' || !body.board.boardId) return false;
    const existing = boards.find(row => String(row[0]) === body.board.boardId || row[5] === body.board.shareToken);
    if(existing)return existing[9] === creator;
    return !(rows.get('Deleted_Boards') ?? []).some(row => row[0] === body.board.boardId || row[5] === body.board.shareToken);
  }
  if (action === 'savePhotoTiles' || action === 'deleteBoard') {
    if (!creator || !token) return false;
    const existing = boards.find(row => row[5] === token);
    return existing?.[9] === creator && (!body.boardId || existing[0] === body.boardId);
  }
  return action !== 'playerPicks';
}

function isPagesOrigin(request) {
  return !!edition.pagesOrigin && request.headers.get('Origin') === edition.pagesOrigin;
}

function pagesHeaders(request) {
  const headers = new Headers({'Cache-Control':'no-store',Vary:'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  if (isPagesOrigin(request)) headers.set('Access-Control-Allow-Origin',edition.pagesOrigin);
  return headers;
}

function preflight(request) {
  if (!isPagesOrigin(request)) return new Response(null,{status:403});
  const method=request.headers.get('Access-Control-Request-Method');
  const requested=(request.headers.get('Access-Control-Request-Headers')||'')
    .split(',').map(name=>name.trim().toLowerCase()).filter(Boolean);
  if (!['GET','POST'].includes(method) || requested.some(name=>!['content-type','x-board-creator'].includes(name))) {
    return new Response(null,{status:403});
  }
  const headers=pagesHeaders(request);
  headers.set('Access-Control-Allow-Methods','GET, POST');
  headers.set('Access-Control-Allow-Headers','Content-Type, X-Board-Creator');
  return new Response(null,{status:204,headers});
}

async function boardApi(request, env, url) {
  if (!['GET','POST'].includes(request.method)) {
    return json({ok:false,error:'METHOD_NOT_ALLOWED'});
  }
  if (!isPagesOrigin(request) && (request.headers.get('Sec-Fetch-Site') === 'cross-site' ||
      (request.headers.has('Origin') && request.headers.get('Origin') !== url.origin))) {
    return json({ok:false,error:'ORIGIN_NOT_ALLOWED'});
  }
  let body;
  try { body = await readRequest(request, isPagesOrigin(request)?edition.pagesOrigin:url.origin); }
  catch (error) { return json({ok:false,error:error.message}); }
  const action = body?.action ?? url.searchParams.get('action') ?? 'health';
  if(!['health','ping','board','photoTiles','playerPicks','saveBoard','savePhotoTiles','listBoards','deleteBoard','claimSquare','claimSquares','releaseSquares'].includes(action))return json({ok:false,error:'UNKNOWN_ACTION'});
  const token = body?.token ?? url.searchParams.get('token');
  if (token && !tokenInEdition(token)) return json({ok:false,error:'BOARD_NOT_FOUND'});
  const creator = edition.creatorAccess ? await creatorIdentity(request) : '';
  if(edition.creatorAccess){
    if(token && !token.startsWith(edition.slug+'_'))return json({ok:false,error:'BOARD_NOT_FOUND'});
    if(body)body.owner=creator;
  }
  const claimHash = body?.claimKey
    ? await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(body.claimKey)))
      .then(bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''))
    : '';
  for (let attempt = 0; attempt < 6; attempt++) {
    const {results} = await env.DB.prepare(rowQuery).all();
    if (!results.length) throw Error('Board database migration is missing');
    const before = new Map(), after = new Map();
    for (const {sheet, position, row_data} of results) {
      if (sheet === null) continue;
      if (!before.has(sheet)) { before.set(sheet, []); after.set(sheet, []); }
      before.get(sheet)[position] = row_data;
      after.get(sheet)[position] = JSON.parse(row_data);
    }
    if (action === 'health' || action === 'ping') {
      return json({...app(request, after, body, claimHash), edition:edition.slug});
    }
    if(edition.creatorAccess && !mayAccessBoard(action,token,body,after,creator))return json({ok:false,error:'CREATOR_ACCESS_REQUIRED'});
    const result = app(request, after, body, claimHash);
    if (!result.ok || !body || (edition.creatorAccess&&['board','photoTiles'].includes(action))) return json(result);
    const changes = patchRows(before, after);
    if (!changes.length || await commit(env.DB, results[0].version, changes)) return json(result);
  }
  return json({ok:false,error:'BOARD_BUSY_RETRY'});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/boards') {
      if (request.method==='OPTIONS')return preflight(request);
      try {
        const response=await boardApi(request,env,url);
        response.headers.set('Vary','Origin');
        if(isPagesOrigin(request))response.headers.set('Access-Control-Allow-Origin',edition.pagesOrigin);
        return response;
      }
      catch (error) {
        console.error('Board service:', error.message);
        return Response.json({ok:false,error:'BOARD_SERVICE_UNAVAILABLE'}, {
          status:503,headers:pagesHeaders(request)
        });
      }
    }
    if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405});
    const file = ['/', '/shared.html'].includes(url.pathname) ? 'index.html' : url.pathname.slice(1);
    if (!Object.hasOwn(files, file)) return new Response('Page not found', {status:404});
    const {bytes,type} = files[file];
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(bytes), c=>c.charCodeAt(0)), {
      headers:{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"object-src 'none'; base-uri 'self'"}
    });
  }
};
