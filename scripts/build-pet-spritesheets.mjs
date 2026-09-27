import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const root=path.resolve('assets/pet');
const allNames=['interaction','sleep','attention','drink','stretch','eat','computer','think','exercise','gaming_break','posture','eye_rest','personal_care','supplement','cleaning','work_study','break','hobby','encourage','idle'];
const names=process.argv.slice(2);if(!names.length)names.push(...allNames);if(names.some(name=>!allNames.includes(name)))throw new Error(`Unknown animation: ${names.find(name=>!allNames.includes(name))}`);
async function stripEdgeMatte(buffer,lightThreshold=188){
  const {data,info}=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height,channels}=info,seen=new Uint8Array(width*height),queue=new Int32Array(width*height);let head=0,tail=0;
  const background=i=>{const p=i*channels,r=data[p],g=data[p+1],b=data[p+2],spread=Math.max(r,g,b)-Math.min(r,g,b);return data[p+3]===0||spread<30&&(Math.min(r,g,b)>lightThreshold||Math.max(r,g,b)<8)};
  const add=i=>{if(!seen[i]&&background(i)){seen[i]=1;queue[tail++]=i}};
  for(let x=0;x<width;x++){add(x);add((height-1)*width+x)}for(let y=0;y<height;y++){add(y*width);add(y*width+width-1)}
  while(head<tail){const i=queue[head++],x=i%width,y=(i/width)|0;data[i*channels+3]=0;if(x)add(i-1);if(x+1<width)add(i+1);if(y)add(i-width);if(y+1<height)add(i+width)}
  return sharp(data,{raw:info}).png().toBuffer();
}
async function stripIsolatedMatte(buffer){
  const {data,info}=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true}),{width,height,channels}=info;
  const seen=new Uint8Array(width*height),queue=new Int32Array(width*height);
  for(let i=0;i<seen.length;i++)if(!seen[i]&&data[i*channels+3]){
    let head=0,tail=1,minX=width,minY=height,maxX=0,maxY=0,light=true,brightness=0;queue[0]=i;seen[i]=1;
    while(head<tail){const n=queue[head++],x=n%width,y=(n/width)|0,p=n*channels;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);brightness+=(data[p]+data[p+1]+data[p+2])/3;light&&=Math.max(data[p],data[p+1],data[p+2])-Math.min(data[p],data[p+1],data[p+2])<32&&(data[p]+data[p+1]+data[p+2])/3>150;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy,j=ny*width+nx;if((dx||dy)&&nx>=0&&nx<width&&ny>=0&&ny<height&&!seen[j]&&data[j*channels+3]){seen[j]=1;queue[tail++]=j}}
    }
    const edge=minX<10||maxX>=width-10;
    const darkEdge=edge&&maxX-minX<3&&maxY-minY<20&&brightness/tail<100;
    if(tail<=20&&(light||darkEdge))for(let j=0;j<tail;j++)data[queue[j]*channels+3]=0;
  }
  return sharp(data,{raw:info}).png().toBuffer();
}
for(const name of names){
  const dir=path.join(root,'generated',name),sheetFile=path.join(dir,'source-sheet.png');
  const meta=await sharp(sheetFile).metadata();const cw=Math.floor(meta.width/4),ch=Math.floor(meta.height/2);
  if(Math.abs(meta.width/4-meta.height/2)>3)throw new Error(`${name} source is not a 4x2 square-cell animation grid (${meta.width}x${meta.height})`);
  const framePaths=[];await mkdir(path.join(dir,'raw'),{recursive:true});await mkdir(path.join(root,'frames',name),{recursive:true});
  for(let i=0;i<8;i++){
    const left=Math.round((i%4)*meta.width/4),top=Math.floor(i/4)*ch,width=Math.round((i%4+1)*meta.width/4)-left;
    const raw=await sharp(sheetFile).extract({left,top,width,height:ch}).png().toBuffer();
    const rawPath=path.join(dir,'raw',`${String(i).padStart(2,'0')}.png`);await sharp(raw).toFile(rawPath);
    const cleared=await stripEdgeMatte(raw,name==='idle'?90:188);const trimmed=await sharp(cleared).trim({background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
    const resized=await sharp(trimmed).resize({width:112,height:112,fit:'inside',kernel:sharp.kernel.nearest}).png().toBuffer({resolveWithObject:true});
    const output=path.join(root,'frames',name,`${String(i).padStart(2,'0')}.png`);
    const frame=await sharp({create:{width:128,height:128,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:resized.data,left:Math.floor((128-resized.info.width)/2),top:128-resized.info.height-4}]).png().toBuffer();
    await sharp(await stripIsolatedMatte(frame)).png().toFile(output);framePaths.push(output);
  }
  const hashes=new Map();for(const file of framePaths){const meta=await sharp(file).metadata();if(meta.width!==128||meta.height!==128||!meta.hasAlpha)throw new Error(`Invalid normalized frame ${file}`);const hash=crypto.createHash('sha256').update(await readFile(file)).digest('hex');if(hashes.has(hash))throw new Error(`${name}: duplicate ${path.basename(file)} matches ${path.basename(hashes.get(hash))}`);hashes.set(hash,file)}
  const sheet=await sharp({create:{width:1024,height:128,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(framePaths.map((input,i)=>({input,left:i*128,top:0}))).png().toFile(path.join(root,'spritesheets',`${name}.png`));
  if(sheet.width!==1024||sheet.height!==128)throw new Error(`${name}: invalid spritesheet size`);
  console.log(`${name}: ${sheet.width}x${sheet.height}, 8 unique RGBA frames`);
}
