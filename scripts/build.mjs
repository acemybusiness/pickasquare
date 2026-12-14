import { psMask } from './ps-art.mjs';
import { psPalette } from './ps-palette.mjs';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const [configFile = 'editions/pick-a-square.json', destination = 'dist'] = process.argv.slice(2);
const config = JSON.parse(await readFile(configFile, 'utf8'));
const { slug, name, shortName, version, androidId, colors, origin = '', pagesOrigin = '', backendOrigin = '' } = config;
if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 50 ||
    !name?.trim() || !shortName?.trim() || !/^\d+\.\d+\.\d+$/.test(version) ||
    !/^([a-z][a-z0-9]*\.)+[a-z][a-z0-9]*$/.test(androidId)) {
  throw Error('Set the edition slug, names, release version and unique Android package ID.');
}
if (origin && (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || /matts\.acemybusiness\.app$/i.test(origin))) {
  throw Error('Set origin to this edition’s dedicated HTTPS website.');
}
if ([pagesOrigin,backendOrigin].some(value => value && !/^https:\/\/[a-z0-9.-]+$/.test(value)) ||
    Boolean(pagesOrigin) !== Boolean(backendOrigin) || (pagesOrigin && config.creatorAccess !== true)) {
  throw Error('Set dedicated HTTPS frontend and backend origins together with creator access.');
}
for (const key of ['background', 'accent', 'accentLight', 'accentDark']) {
  if (!/^#[a-f0-9]{6}$/i.test(colors?.[key])) throw Error('Invalid edition color: '+key);
}
const loadPng = async key => {
  const data = await readFile(resolve(dirname(configFile), config[key]));
  if (data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw Error(key+' must be a PNG');
  if (key === 'icon' && (data.readUInt32BE(16) !== 512 || data.readUInt32BE(20) !== 512)) {
    throw Error('Use a 512×512 PNG for the app icon');
  }
  return data;
};
// Optional app palette for a buyer. The standard edition keeps the original artwork.
const custom = colors.main !== undefined;
if (custom && (!/^#[0-9a-f]{6}$/i.test(colors.main) || colors.main.toLowerCase()===colors.accent.toLowerCase())) throw Error('Choose a main color and a distinct accent');
const purchase = config.purchaseUrl ? new URL(config.purchaseUrl) : null;
if (purchase && (purchase.protocol!=='https:' || purchase.username || purchase.password)) throw Error('Set a public HTTPS checkout URL');
const artwork = source => custom && config.logo==='neon-logo.png' ? Buffer.from(psPalette(psMask(source),colors.main,colors.accent)) : source;
const logo = artwork(await loadPng('logo'));
const icon = artwork(await loadPng('icon'));
const scheduleLeagues = {
  football:{nfl:'NFL','college-football':'College Football'},
  basketball:{nba:'NBA',wnba:'WNBA','mens-college-basketball':'Men’s College Basketball','womens-college-basketball':'Women’s College Basketball'},
  hockey:{nhl:'NHL'},
  soccer:{'usa.1':'MLS','eng.1':'Premier League','uefa.champions':'UEFA Champions League','esp.1':'La Liga','ger.1':'Bundesliga','ita.1':'Serie A','fra.1':'Ligue 1'},
  baseball:{mlb:'MLB'}
};
const edition = { scheduleLeagues, creatorAccess: config.creatorAccess === true, slug, name, version: 'v'+version, origin, pagesOrigin, backendOrigin, neon: config.theme === 'neon', backdrop: !!config.backdrop, venues: [], pickers: [] };
const escapeMarkup = text => text.replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[character]));
const assets = new Map();
const add = (file, content, type) => assets.set(file, { content: Buffer.from(content), type });
add('app-logo.png', logo, 'image/png');
add('app-icon.png', icon, 'image/png');
const neon = config.theme === 'neon';
const themeCss = neon ? await readFile('template/neon.css', 'utf8') : '';
const loadArtwork = async (path, output) => {
  const artwork = await readFile(resolve(dirname(configFile), path));
  if (artwork.toString('ascii', 0, 4) !== 'RIFF' || artwork.toString('ascii', 8, 12) !== 'WEBP') {
    throw Error(path + ' artwork must be a WebP image');
  }
  add(output, artwork, 'image/webp');
};
for (const key of ['splash', 'backdrop']) {
  if (neon && config[key]) await loadArtwork(config[key], 'app-'+key+'.webp');
}
const venues = [];
for (const sport of ['football', 'hockey', 'soccer', 'basketball', 'baseball']) {
  if (neon && config.sportBackdrops?.[sport]) {
    const file = 'venue-'+sport+'.webp';
    await loadArtwork(config.sportBackdrops[sport], file);
    edition.venues.push(sport);
    venues.push('body.neon-theme[data-sport="'+sport+'"]{--venue:url("'+file+'")}');
  }
  if (config.sportPickers?.[sport]) {
    const file = 'picker-'+sport+'.webp';
    await loadArtwork(config.sportPickers[sport], file);
    edition.pickers.push(sport);
    venues.push('body[data-sport="'+sport+'"]{--picker-art:url("'+file+'")}');
  }
}
for (const file of await readdir('template/fonts')) {
  add('fonts/'+file, await readFile('template/fonts/'+file), file.endsWith('.ttf') ? 'font/ttf' : 'text/plain');
}
add('handwritten-digits-v1.json', await readFile('template/handwritten-digits-v1.json'), 'application/json');
const pageTemplate = await readFile('template/index.html', 'utf8');
const swTemplate = await readFile('template/sw.js', 'utf8');
const revision = createHash('sha256').update(pageTemplate).update(swTemplate).update(themeCss).update(JSON.stringify(config));
for (const asset of assets.values()) revision.update(asset.content);
function textInk(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b>.179?'#000':'#fff'
}
const buyerCss = custom ? ((main,accent)=>`
  body.neon-theme{--brand:${main};--trim:${accent};--on-brand:${textInk(main)};--on-trim:${textInk(accent)};--neon-violet:var(--brand);--neon-gold:var(--trim)}
  body.neon-theme.has-splash .msaHero,body.neon-theme.has-splash[data-sport][data-venue] .msaHero{
   background:linear-gradient(90deg,${main}f2,${main}a8),var(--venue,url("app-splash.webp")) center/cover!important;border-color:var(--trim)!important}
  body.neon-theme.has-splash .msaHero .msaHeroText h1{color:${textInk(main)}!important;background:none!important;-webkit-text-fill-color:currentColor!important;filter:none!important;white-space:normal!important;overflow-wrap:anywhere;font-size:clamp(19px,${name.length>24?'3.2vw':'5vw'},54px)!important}
  body.neon-theme.has-splash :is(.panel,.topbar,.layout,.modalBox,.boardShell){border-color:var(--trim)!important;background:linear-gradient(${main}55,${main}24),#100e19ed!important;box-shadow:0 0 11px ${main}60!important}
  body.neon-theme.has-splash .boardGrid{background:var(--brand)!important}
  body.neon-theme.has-splash button:not(.secondary):not(.blueAction):not(.danger):not(.good):not(.playerPickBtn):not(.cell):not([aria-pressed=true]){color:${textInk(accent)}!important;background:var(--trim)!important;border-color:var(--trim)!important;text-shadow:none!important}
  body.neon-theme.has-splash button:is(.secondary,.blueAction):not(.danger):not(.good):not([aria-pressed=true]){color:${textInk(main)}!important;background:var(--brand)!important;border-color:var(--trim)!important;box-shadow:none!important}
  body.neon-theme.has-splash .boardGrid .cell:not(.claimed):not(.hasImage){background:linear-gradient(${main}55,${main}33),#100e19!important;border-color:var(--brand)!important;box-shadow:inset 0 0 6px ${main}44!important}
  body.neon-theme.has-splash .boardGrid :is(.topNum,.leftNum){background:var(--brand)!important;color:${textInk(main)}!important;border-color:var(--trim)!important}
  body.neon-theme.has-splash .msaHero{box-shadow:inset 0 0 0 3px ${main},inset 0 0 0 4px ${accent}80,0 0 12px ${main}77!important}
  body.neon-theme.has-splash .msaHero::after{background:none!important}
  body.neon-theme.has-splash :is(.msaLogo,.boardLogoCorner img){filter:drop-shadow(0 0 10px ${main}aa)!important}
  body.neon-theme.has-splash .boardLogoCorner{background:${main}55!important}
  body.neon-theme.has-splash .field :is(input,select){border-color:${accent}99!important}
  `)(colors.main,colors.accent) : '';
const parameters = {
  NAME_HTML: escapeMarkup(name),
  CHECKOUT: escapeMarkup(purchase?.href || ''),
  THEME_CLASS: neon ? 'neon-theme' : '',
  ARTWORK_CLASSES: ['splash', 'backdrop']
    .filter(key => assets.has('app-'+key+'.webp'))
    .map(key => 'has-'+key)
    .join(' '),
  THEME_CSS: themeCss + "\n" + venues.join("\n") + buyerCss,
  ARTWORK_CACHE: [...assets.keys()].filter(file => file.endsWith('.webp'))
    .map(file => '  "./'+file+'",').join('\n'),
  LOGO_URL: 'data:image/png;base64,'+logo.toString('base64'),
  VERSION: edition.version,
  EDITION_JS: JSON.stringify(edition).replace(/</g, '\\u003c'),
  SLUG: slug,
  CACHE_VERSION: revision.digest('hex').slice(0, 16),
  BACKGROUND: colors.main || colors.background,
  ACCENT: colors.accent,
  ACCENT_LIGHT: colors.accentLight,
  ACCENT_DARK: colors.accentDark
};
const render = content => content.replace(/@@([A-Z_]+)@@/g, (_, key) => {
  if (!(key in parameters)) throw Error('Unknown edition parameter '+key);
  return parameters[key];
});
let html = render(pageTemplate);
if(custom) html=html.replace("ctx.fillStyle=EDITION.neon?'#170d2688'", "ctx.fillStyle=EDITION.neon?'"+colors.main+"99'")
  .replace("ctx.fillStyle=EDITION.neon?titleFill", "ctx.fillStyle=EDITION.neon?'"+colors.accent+"'");
add('index.html', html, 'text/html; charset=utf-8');
add('shared.html', html, 'text/html; charset=utf-8');
add('sw.js', render(swTemplate), 'text/javascript; charset=utf-8');
add('manifest.webmanifest', JSON.stringify({
  id: '/'+slug, name, short_name: shortName, description: 'Play, Select, Win',
  start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait-primary',
  background_color: colors.main || colors.background, theme_color: colors.main || colors.background,
  icons: [
    { src: 'app-icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'app-icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
}, null, 2), 'application/manifest+json');
for (const [file, {content}] of assets) {
  const output = join(destination, 'web', file);
  await mkdir(dirname(output), {recursive: true});
  await writeFile(output, content);
}
await writeFile(join(destination, 'capacitor.config.json'), JSON.stringify({
  appId: androidId, appName: name, webDir: 'web', server: { androidScheme: 'https' }
}, null, 2));
const files = Object.fromEntries([...assets].filter(([file]) => file !== 'shared.html')
  .map(([file, {content, type}]) => [file, {bytes: content.toString('base64'), type}]));
const implementation = await readFile('worker/index.js', 'utf8');
const rules = await readFile('worker/rules.js', 'utf8');
const server = 'const edition = '+JSON.stringify(edition)+';\nconst files = '+JSON.stringify(files)+';\n'
  + implementation.replace('/* BOARD_RULES */', () => rules);
await mkdir(join(destination, 'server'), {recursive: true});
await writeFile(join(destination, 'server/index.js'), server);
