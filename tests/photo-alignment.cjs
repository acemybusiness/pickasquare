// No user photograph is stored in this repository. Optionally supply one locally:
// node photo-alignment.cjs /absolute/path/to/Thanksgiving-photo.jpg
const {setup}=require('./dom-harness.cjs');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
(async()=>{
 const h=await setup();
 const canvas=createCanvas(1000,1000),ctx=canvas.getContext('2d');
 ctx.fillStyle='#ddd';ctx.fillRect(0,0,1000,1000);
 const point=(r,c)=>({x:c*99+Math.sin(r*Math.PI/10)*18,y:r*99+Math.sin(c*Math.PI/10)*10});
 ctx.strokeStyle='#222';ctx.lineWidth=4;
 for(let r=0;r<=10;r++){ctx.beginPath();for(let c=0;c<=10;c++){const p=point(r,c);c?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)}ctx.stroke()}
 for(let c=0;c<=10;c++){ctx.beginPath();for(let r=0;r<=10;r++){const p=point(r,c);r?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)}ctx.stroke()}
 const open=[5,8,16,32,50,51,62,70,89,92,96];
 ctx.fillStyle='#222';ctx.font='20px Arial';for(let i=0;i<100;i++){if(open.includes(i+1))continue;const p=point(Math.floor(i/10)+.5,i%10+.15);ctx.fillText('Name',p.x,p.y)}
 h.w.__ctx=ctx;h.w.__pixels=ctx.getImageData(0,0,1000,1000);h.e('straightenPhotoGrid(__ctx,__pixels)');
 const cell=createCanvas(100,100),cc=cell.getContext('2d');h.w.__cell=cc;
 const detected=[];for(let i=0;i<100;i++){cc.drawImage(canvas,i%10*100,Math.floor(i/10)*100,100,100,0,0,100,100);if(h.e('cellLooksBlank(__cell)'))detected.push(i+1)}
 assert.deepEqual(detected,open);console.log('PASS curved grid preserves all 89 names and 11 open squares');
 cc.fillStyle='#ddd';cc.fillRect(0,0,100,100);cc.strokeStyle='#e6c400';cc.lineWidth=12;cc.beginPath();cc.moveTo(15,0);cc.lineTo(45,100);cc.stroke();assert(h.e('cellLooksBlank(__cell)'));cc.fillStyle='#222';cc.font='22px Arial';cc.fillText('Sam',20,55);assert(!h.e('cellLooksBlank(__cell)'));console.log('PASS yellow marker is ignored while overlaid names remain occupied');
 // Bright names on orange squares must not be discarded as highlighter.
 for(const color of ['#ff5c33','#ff6033','#e6a72e','#b15aff','#5555ff','#ff2085','#31ff32']){
  for(const name of ['Ava','M','Alexandra']){
   cc.fillStyle=color;cc.fillRect(0,0,100,100);cc.fillStyle='#fff';cc.font='bold 22px Arial';cc.textAlign='center';cc.fillText(name,50,53);
   for(const format of ['image/png','image/jpeg']){
    const encoded=await loadImage(cell.toBuffer(format));const sample=createCanvas(100,100),sampleCtx=sample.getContext('2d');sampleCtx.drawImage(encoded,0,0);h.w.__sampleCtx=sampleCtx;
    assert.equal(h.e('cellLooksBlank(__sampleCtx)'),false,color+' '+name+' '+format);
   }
  }
 }
 console.log('PASS short and long light names survive orange, gold and other digital fills in PNG and JPEG');
 const standard=createCanvas(800,900),sc=standard.getContext('2d');sc.fillStyle='#888';sc.fillRect(0,0,800,900);sc.fillStyle='#eee';sc.fillRect(60,120,660,700);sc.fillStyle='#b0df83';sc.fillRect(80,160,605,55);sc.fillRect(80,160,55,605);sc.strokeStyle='#222';sc.lineWidth=3;
 for(let i=0;i<=11;i++){sc.beginPath();sc.moveTo(80+i*55,160);sc.lineTo(80+i*55,765);sc.stroke();sc.beginPath();sc.moveTo(80,160+i*55);sc.lineTo(685,160+i*55);sc.stroke()}
 h.w.__standard=standard;const found=Array.from(h.e('detectPrintedPhotoGrid(__standard)'));
 assert.equal(found.length,4);const expected=[{x:135,y:215},{x:685,y:215},{x:685,y:765},{x:135,y:765}];for(let i=0;i<4;i++)assert(Math.hypot(found[i].x-expected[i].x,found[i].y-expected[i].y)<25);console.log('PASS standard printed grid is found without photo coordinates');
 sc.fillStyle='#eee';sc.fillRect(0,0,800,900);assert.equal(h.e('detectPrintedPhotoGrid(__standard)'),null);console.log('PASS unrelated photos retain manual alignment fallback');
 if(process.argv[2]){
 h.w.__photo=await loadImage(process.argv[2]);const {width,height}=h.w.__photo;
 // Pre-size canvas bridges before contexts are acquired by the real frontend.
 for(const [id,w,ht]of [['ocrSourceCanvas',width,height],['ocrWorkCanvas',1000,1000],['ocrCellCanvas',100,100]]){const c=h.w.document.getElementById(id);c.width=w;c.height=ht}
 h.e('ocrState.img=__photo;ocrState.quad=detectPrintedPhotoGrid(__photo);scanPhotoSquares()');
 const actual=Array.from(h.e('ocrState.review.map((v,i)=>v?null:i+1).filter(Boolean)'));assert.deepEqual(actual,open);console.log('PASS supplied Thanksgiving photo: 89 filled, 11 open, exact square positions');
 for(const [label,color]of [['unshaded',[235,235,235]],['yellow',[235,221,125]],['pink',[235,155,190]]]){
 const variant=createCanvas(width,height),vc=variant.getContext('2d');vc.drawImage(h.w.__photo,0,0);const pixels=vc.getImageData(0,0,width,height);
 for(let p=0;p<pixels.data.length;p+=4){const [r,g,b]=pixels.data.slice(p,p+3);if(g>100&&g-r>14&&g-b>14){const light=(r+g+b)/3/190;for(let c=0;c<3;c++)pixels.data[p+c]=Math.min(255,color[c]*light)}}vc.putImageData(pixels,0,0);
 h.w.__variant=variant;h.e('ocrState.img=__variant;ocrState.quad=detectPrintedPhotoGrid(__variant);scanPhotoSquares()');assert.deepEqual(Array.from(h.e('ocrState.review.map((v,i)=>v?null:i+1).filter(Boolean)')),open);console.log('PASS '+label+' header variant: automatic grid and exact 89/11 occupancy');
 }

 }
 h.dom.window.close();
})().catch(e=>{console.error(e);process.exit(1)});
