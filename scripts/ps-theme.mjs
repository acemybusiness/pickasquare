// One palette for the original builder, installed game and downloadable game.
// Only app-owned colors are themed. Claims, team colors, status marks and photos
// remain data and must never be remapped to the owner's two brand colors.
export function themeSquares(page,{main,accent,name}){
 const rgb=hex=>hex.slice(1,7).match(/../g).map(v=>parseInt(v,16))
 const encode=channels=>'#'+channels.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')
 const mix=(a,b,t)=>encode(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t))
 const lightness=color=>rgb(color).reduce((sum,c,i)=>{
  const n=c/255
  return sum+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
 },0)
 const ink=color=>lightness(color)>.179?'#000000':'#ffffff'
 const tint=(color,min)=>{
  let out=color
  for(let i=1;i<=20&&lightness(out)<min;i++)out=mix(color,'#ffffff',i/20)
  return out
 }
 const shade=(color,amount)=>mix('#080808',color,amount)
 const floor=shade(main,.10),panel=shade(main,.19),surface=shade(main,.25),field=shade(main,.09)
 const label=tint(accent,.59),text=mix('#ffffff',main,.07),subtle=mix('#ffffff',main,.23)
 const line=tint(accent,.26),grid=tint(main,.16),border=mix(field,line,.64)
 const onMain=ink(main),onAccent=ink(accent)
 const contrast=(a,b)=>(Math.max(lightness(a),lightness(b))+.05)/(Math.min(lightness(a),lightness(b))+.05)
 const plus=contrast(main,accent)>=3?accent:onMain
 // Remap the legacy gradient stops, shadows, highlights and dialog styles.
 // Keep alpha and relative brightness, including when a customer picks white.
 const ramps=new Map()
 function themeColor(hex){
  if(ramps.has(hex))return ramps.get(hex)
  const full=hex.length<6?hex.slice(1).split('').map(c=>c+c).join(''):hex.slice(1)
  const [r,g,b]=rgb('#'+full),top=Math.max(r,g,b),low=Math.min(r,g,b)
  if(top===low||g>r&&g>b||r>g*1.5&&b>=g&&r>2*b)return hex
  const warm=r>=b&&g>=b
  const target=warm?accent:main
  const value=low*.52+top*.48
  let color
  if(value<85)color=shade(target,Math.min(.34,value/195))
  else if(value<165)color=mix(tint(target,.19),'#ffffff',(value-85)/280)
  else color=mix(tint(target,.49),'#ffffff',(value-165)/96)
  const result=color+full.slice(6)
  ramps.set(hex,result)
  return result
 }
 function paint(values){
  return values.replace(/#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b/ig,themeColor)
   .replace(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)([^)]*)\)/g,(_,r,g,b,alpha)=>
    (alpha?'rgba(':'rgb(')+rgb(themeColor(encode([+r,+g,+b]))).join(',')+alpha+')')
 }
 const scenery=`radial-gradient(ellipse at 70% 0%,${surface},${floor} 80%)`
 page=page.replace(/<meta name="theme-color" content="#[a-f0-9]{6}">/i,()=>'<meta name="theme-color" content="'+main+'">')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,sheet=>
   sheet.replace(/:([^{};]+)(?=[;}])/g,(_,value)=>':'+paint(value))
    .replace(/url\("app-(?:backdrop|splash)\.webp"\)/g,()=>scenery))
  .replace(/<div style="text-align:center;padding:7px;[^>]*><a style="[^"]*"/,s=>paint(s))
  .replace(/const SPORTS=\{[^\n]+\};/,line=>line.replace(/'#[a-f0-9]{6}'/ig,()=>"'"+accent+"'"))
  .replace("ctx.fillStyle='#050508'",()=>"ctx.fillStyle='"+floor+"'")
  .replace("ctx.strokeStyle='#140b2280'",()=>"ctx.strokeStyle='"+floor+"80'")
  .replace(":'#ffe08b'}",()=>":'"+label+"'}")
 // The export canvas has its own drawing commands, independent of CSS.
 const canvasColors={
  '#03070d':floor,'#071525':panel,'#020305':floor,'#10071992':floor+'be','#170d2688':panel+'ba',
  '#bd8af0':line,'#482170':shade(main,.42),'#2d1647':surface,'#1c0b2e':panel,'#a354df':grid,
  '#d3994d':line,'#d4a64a':line,'#102642':surface,'#25163a':surface,'#140d23':field,'#1e142e':panel,
  '#fff8db':text,'#ffe697':label,'#eeb743':label,'#f1ccff':label,'#b870f2':label,
  '#ffe08b':label,'#ffe7a0':label,'#f6fbff':text,'#fff7d4':text,'#d8a64b':label,'#78d7ff':text,
  '#101f30':surface,'#d8e4f3':text
 }
 const start=page.indexOf('async function exportPNG(',page.indexOf('<script id="msa-v1-app">')),end=page.indexOf('function fit(ctx,',start)
 if(start<0||end<start)throw Error('Missing board export template')
 const canvas=page.slice(start,end)
  .replace("EDITION.neon&&EDITION.backdrop?'app-backdrop.webp':''","''")
  .replace(/#[\da-f]{6,8}\b/ig,s=>canvasColors[s]||s)
  .replace('rgba(255,220,116,.7)',()=>accent+'b3')
  .replace("ctx.fillStyle=EDITION.neon?titleFill",()=>"ctx.fillStyle=EDITION.neon?'"+label+"'")
 page=page.slice(0,start)+canvas+page.slice(end)
 const css=`<style id="paid-colors">
 body.neon-theme{--brand:${main};--trim:${accent};--on-brand:${onMain};--on-trim:${onAccent};
 --gold:${label};--neon-violet:var(--brand);--neon-gold:var(--trim);--neon-ink:${floor};--neon-panel:${panel};
 --neon-bright:${label};--sport-accent:var(--trim)!important;--sport-surface:${panel}!important;
 --sport-panel:${main}55!important;color:${text};accent-color:var(--trim);color-scheme:dark}
 body.neon-theme.has-splash .msaHero,body.neon-theme.has-splash[data-sport][data-venue] .msaHero{
 background:linear-gradient(90deg,${main}f2,${main}d9),var(--venue,${scenery}) center/cover!important;
 border-color:var(--trim)!important;box-shadow:inset 0 0 0 3px ${main},inset 0 0 0 4px ${accent}80,0 0 12px ${main}77!important}
 body.neon-theme.has-splash .msaHero::after{background:none!important}
 body.neon-theme.has-splash .msaHero .msaHeroText h1{color:${onMain}!important;background:none!important;-webkit-text-fill-color:currentColor!important;filter:none!important;white-space:normal!important;overflow-wrap:anywhere;font-size:clamp(19px,${name.length>24?'3.2vw':'5vw'},54px)!important}
 body.neon-theme.has-splash :is(.msaLogo,.boardLogoCorner img){filter:drop-shadow(0 0 10px ${main}aa)!important}
 body.neon-theme.has-splash :is(.panel,.topbar,.modalBox,.shareCard,.boardShell){border-color:${line}!important;background:linear-gradient(155deg,${panel}f5,${floor}f5)!important;box-shadow:0 0 11px ${main}60!important}
 body.neon-theme :is(#ocrPanel,#newBoardDialog,#pasPlans,.modalBox,.toast){background:${panel}!important;border-color:${line}!important;color:${text}!important}
 body.neon-theme :is(.field,.matchupInputs,.photoTeamFields,.modalBox,dialog,.gameCheckRow,.linkBoardBox,.publicPickPanel,.panel) :is(input:not([type=color]):not([type=checkbox]):not([type=radio]),select,textarea){
 background:${field}!important;color:${text}!important;border-color:${border}!important;box-shadow:none!important;caret-color:${label}}
 body.neon-theme :is(input,textarea)::placeholder{color:${subtle}!important;opacity:.78}
 body.neon-theme :is(input,select,textarea,button,a):focus-visible{outline:2px solid ${label}!important;outline-offset:2px}
 body.neon-theme .app :is(.panel h3,.panelHead h3,.miniStat .lab,.field label:not(.filePickBtn),.gameCheckRow label,.savedBoardName){color:${label}!important;text-shadow:0 1px 2px #0009!important}
 body.neon-theme :is(.miniStat,.savedCard,.playerPickBtn,.activeBadge,.linkBoardBox,.hint:not(.on):not([data-save-state])){
 background:linear-gradient(155deg,${surface},${floor})!important;color:${text}!important;border-color:${border}!important;box-shadow:none!important}
 body.neon-theme #playerPickGrid button.playerPickBtn{background:${surface}!important;color:${text}!important;border-color:${border}!important}
 body.neon-theme .playerPickBtn.active{outline:2px solid ${label};outline-offset:-2px}
 body.neon-theme.has-splash button:not(.secondary):not(.blueAction):not(.danger):not(.good):not(.playerPickBtn):not(.cell):not(.paymentTap):not([aria-pressed=true]):not(#ocrReviewGrid button),body.neon-theme .field label.filePickBtn{
 color:var(--on-trim)!important;background:var(--trim)!important;border-color:${line}!important;text-shadow:none!important;box-shadow:none!important}
 body.neon-theme.has-splash button:is(.secondary,.blueAction):not(.danger):not(.good):not([aria-pressed=true]){
 color:var(--on-brand)!important;background:var(--brand)!important;border-color:${line}!important;box-shadow:none!important;text-shadow:none!important}
 body.neon-theme #ocrPanel :is(#ocrCameraBtn,#ocrFileBtn,.filePickBtn),body.neon-theme #doneBtn.saveNearBoard{
 color:${onAccent}!important;-webkit-text-fill-color:${onAccent}!important;background:${accent}!important;border-color:${line}!important;text-shadow:none!important}
 @media(max-width:460px){body.neon-theme .boardControlRow.controlFour #selectToggle{font-size:clamp(10px,3.1vw,13px)!important;padding-inline:1px!important}}
 body.neon-theme #newBtn .pasPlus{color:${plus}}
 body.neon-theme.has-splash .boardGrid{background:${grid}!important}
 body.neon-theme.has-splash .boardGrid .boardLogoCorner{background:${floor}!important}
 body.neon-theme.has-splash[data-sport] .boardGrid .cell:not(.claimed):not(.hasImage){
 background:linear-gradient(145deg,${surface},${field},${panel})!important;color:${text}!important;border-color:${grid}!important;box-shadow:inset 0 0 6px ${main}44!important}
 body.neon-theme.has-splash[data-sport] .boardGrid.selectionOn .cell:not(.claimed):not(.hasImage):hover{box-shadow:inset 0 0 0 2px ${label}!important}
 body.neon-theme .boardGrid .cell.claimed{border-color:${line}!important}
 body.neon-theme.has-splash .boardGrid :is(.topNum,.leftNum){background:var(--brand)!important;color:var(--on-brand)!important;border-color:${line}!important;text-shadow:none!important}
 body.neon-theme .footer.appSignature,body.neon-theme.has-splash .testBar{background:${floor}!important;border-color:${border}!important;color:${text}!important}
 body.neon-theme .testBar a,body.neon-theme :is(.panel,.modalBox) a{color:${label}!important}
 body.neon-theme .pasOffer{color:var(--on-brand);background:var(--brand);border-color:${line}}
 </style>`
 return page.replace('</head>',()=>css+'</head>')
}

