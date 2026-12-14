// The two neon strokes are masks for main (violet) and accent (gold).
// Index once during the build. At delivery time only the small palette changes.
import {inflateSync,deflateSync,crc32} from 'node:zlib'
function chunk(type,bytes){
 const buf=Buffer.alloc(12+bytes.length)
 buf.writeUInt32BE(bytes.length)
 buf.write(type,4)
 bytes.copy(buf,8)
 buf.writeUInt32BE(crc32(buf.subarray(4,-4)),buf.length-4)
 return buf
}
function paeth(a,b,c){
 const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c)
 return x<=y&&x<=z?a:y<=z?b:c
}
export function psMask(png){
 const w=png.readUInt32BE(16),h=png.readUInt32BE(20),header=Buffer.from(png.subarray(16,29)),data=[]
 if(w!==h||w>1024||header[8]!==8||header[9]!==6||header[12])throw Error('Use the RGBA PS artwork')
 for(let i=8;i<png.length;){
  const len=png.readUInt32BE(i)
  if(png.toString('ascii',i+4,i+8)==='IDAT')data.push(png.subarray(i+8,i+8+len))
  i+=12+len
 }
 const rows=inflateSync(Buffer.concat(data)),stride=w*4+1,out=Buffer.alloc((w+1)*h)
 for(let y=0;y<h;y++){
  const offset=y*stride,filter=rows[offset]
  if(filter>4)throw Error('Invalid PNG filter')
  for(let k=1;k<stride;k++){
   const i=offset+k,a=k>4?rows[i-4]:0,b=y?rows[i-stride]:0,c=y&&k>4?rows[i-stride-4]:0
   rows[i]+=filter===1?a:filter===2?b:filter===3?(a+b)>>1:filter===4?paeth(a,b,c):0
  }
  for(let x=0;x<w;x++){
   const i=offset+1+x*4,r=rows[i],g=rows[i+1],b=rows[i+2]
   if(rows[i+3]<128)continue
   const hi=Math.max(r,g,b),lo=Math.min(r,g,b)
   // Keep the black housing, highlights and tiny white reflections neutral.
   const group=hi-lo<12?0:r>b&&g>b?2:1
   const tone=group===0?hi/255:Math.min(1,hi/345+lo/800+Math.max(0,g-lo)/2100)
   out[y*(w+1)+x+1]=1+group*85+Math.round(tone*84)
  }
 }
 header[9]=3
 return Buffer.concat([png.subarray(0,8),chunk('IHDR',header),chunk('PLTE',Buffer.alloc(768)),chunk('tRNS',Buffer.from([0])),chunk('IDAT',deflateSync(out,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
