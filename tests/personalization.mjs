import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {themeSquares} from '../scripts/ps-theme.mjs'
const original=readFileSync('dist/web/index.html','utf8')
assert.ok(original.includes('#a354df')&&original.includes('app-backdrop.webp'))
const teams=html=>html.match(/const RESULT_TEAM_COLORS=.*$/m)[0]
for(const [main,accent] of [['#195e32','#f4bb47'],['#c6301b','#98edf6'],['#ffeedd','#110503'],['#000000','#ffffff'],['#6224bf','#17ab71']]){
 const html=themeSquares(original,{main,accent,name:'Game Night'})
 assert.ok(html.includes('--brand:'+main+';--trim:'+accent))
 assert.equal(teams(html),teams(original))
 const markup=s=>s.split('<body')[1].split('<script id="msa-v1-app">')[0]
 assert.equal(markup(html),markup(original))
 const controlRules=html.match(/<style id="paid-colors">([\s\S]*?)<\/style>/)[1].replace(/[^{}]*\.msaHeroText h1\{[^}]+\}/g,'')
 assert.ok(!/(?:^|[;{])\s*(?:font[^:]*|display|position|padding[^:]*|margin[^:]*|grid[^:]*|width|height|gap|order|flex[^:]*|transform|line-height)\s*:/m.test(controlRules))
 assert.ok(html.includes('ctx.fillStyle=s.color'))
 assert.ok(!/app-(backdrop|splash)\.webp|#cf9cff|#170d2688|#f1ccff|#25163a|#a354df|#57317e|#4b2276/i.test(html))
 for(const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Function(script[1])
 if(main!=='#6224bf'){
  const check=html.replace(teams(html),'')
  for(const [,hex] of check.matchAll(/#([\da-f]{6})(?:[\da-f]{2})?\b/ig)){
   const [r,g,b]=Buffer.from(hex,'hex')
   assert.ok(!(r>g+3&&b>r+3&&b>g+8),'Unexpected violet '+hex)
  }
 }
}
console.log('Personalized colors, backgrounds, exports and team colors passed')
