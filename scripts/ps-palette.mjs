// Both the static builder and the Marketplace use this same two-color ramp.
export function psPalette(mask,main,accent){
 const png=new Uint8Array(mask)
 for(const [group,color] of ['#ffffff',main,accent].entries()){
  for(let c=0;c<3;c++){
   const channel=parseInt(color.slice(1+c*2,3+c*2),16)
   for(let step=0;step<85;step++){
    const t=step/84,curve=t<.64?channel*t/.64:channel+(255-channel)*(t-.64)/.36
    png[41+(1+group*85+step)*3+c]=Math.round(group===0?255*t:curve)
   }
  }
 }
 let crc=-1
 for(let i=37;i<809;i++){
  crc^=png[i]
  for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
 }
 new DataView(png.buffer).setUint32(809,~crc)
 return png
}
