import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import manifest from '../assets/pet/manifest.json' with { type: 'json' };

const root=path.resolve('assets/pet');
let failures=0;

async function inspect(input,label){
  try{
    const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(info.width!==128||info.height!==128)throw new Error(`expected 128x128, got ${info.width}x${info.height}`);
    const seen=new Uint8Array(128*128),queue=new Int32Array(128*128);let head=0,tail=0;
    const add=i=>{if(!seen[i]&&data[i*info.channels+3]!==0){seen[i]=1;queue[tail++]=i}};
    for(let x=0;x<128;x++){add(x);add(127*128+x)}
    for(let y=0;y<128;y++){add(y*128);add(y*128+127)}
    while(head<tail){const i=queue[head++],x=i%128,y=(i/128)|0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=x+dx,ny=y+dy;if((dx||dy)&&nx>=0&&nx<128&&ny>=0&&ny<128)add(ny*128+nx);
      }
    }
    if(tail)throw new Error(`${tail} opaque pixels connected to frame edge`);
    const neutral=new Uint8Array(128*128);let largest=0;
    for(let i=0;i<neutral.length;i++){const p=i*info.channels,r=data[p],g=data[p+1],b=data[p+2];neutral[i]=data[p+3]>100&&Math.max(r,g,b)-Math.min(r,g,b)<26&&(r+g+b)/3>180?1:0}
    for(let i=0;i<neutral.length;i++)if(neutral[i]===1){let size=0;queue[0]=i;neutral[i]=2;head=0;tail=1;
      while(head<tail){const n=queue[head++],x=n%128,y=(n/128)|0;size++;
        for(const j of [x? n-1:-1,x<127?n+1:-1,y?n-128:-1,y<127?n+128:-1])if(j>=0&&neutral[j]===1){neutral[j]=2;queue[tail++]=j}
      }
      largest=Math.max(largest,size);
    }
    if(largest>1500)throw new Error(`${largest} connected neutral opaque pixels suggest a baked background`);
    console.log(`${label} PASS`);
    return true;
  }catch(error){failures++;console.error(`${label} FAIL: ${error.message}`);return false}
}

for(const name of Object.keys(manifest)){
  const hashes=new Map();
  for(let i=0;i<8;i++){
    const label=`${name}/${String(i).padStart(2,'0')}`;
    const file=path.join(root,'frames',name,`${String(i).padStart(2,'0')}.png`);
    await inspect(file,label);
    const meta=await sharp(file).metadata();
    if(!meta.hasAlpha){failures++;console.error(`${label} FAIL: no alpha channel`)}
    const hash=crypto.createHash('sha256').update(await readFile(file)).digest('hex');
    if(hashes.has(hash)){failures++;console.error(`${label} FAIL: duplicate of ${hashes.get(hash)}`)}hashes.set(hash,label);
  }
  const sheet=path.join(root,'spritesheets',`${name}.png`),meta=await sharp(sheet).metadata();
  if(meta.width!==1024||meta.height!==128||!meta.hasAlpha){failures++;console.error(`${name}.png FAIL: expected 1024x128 RGBA`);continue}
  for(let i=0;i<8;i++)await inspect(await sharp(sheet).extract({left:i*128,top:0,width:128,height:128}).png().toBuffer(),`${name}.png/${String(i).padStart(2,'0')}`);
}
if(failures)throw new Error(`${failures} pet asset validation failure(s)`);
