import sharp from 'sharp';
import path from 'node:path';

const root=path.resolve('assets/ui'),atlas=path.join(root,'generated/ui-atlas.png'),toggle=path.join(root,'generated/toggle-states.png');
const runtime=path.join(root,'runtime');

async function save(input,file,size){
  let image=(input?.extract?input:sharp(input)).ensureAlpha().trim({background:{r:0,g:0,b:0,alpha:0}});
  if(size)image=image.resize(size,size,{fit:'contain',kernel:sharp.kernel.nearest,background:{r:0,g:0,b:0,alpha:0}});
  const {data,info}=await image.raw().toBuffer({resolveWithObject:true});
  for(let i=3;i<data.length;i+=info.channels)data[i]=data[i]<160?0:255;
  await sharp(data,{raw:info}).png().toFile(file);
}
async function crop(file,left,top,width,height,out,size){
  const cropped=await sharp(file).extract({left,top,width,height}).png().toBuffer();
  await save(cropped,out,size);
}

await save(path.join(root,'generated/panel-frame.png'),path.join(runtime,'panel/frame.png'));
for(const [i,name] of ['normal','hover','pressed','disabled'].entries())await crop(atlas,i*384,600,384,180,path.join(runtime,`buttons/${name}.png`));
for(const [i,name] of ['active','inactive','hover'].entries())await crop(atlas,i*512,790,512,230,path.join(runtime,`tabs/${name}.png`));
for(const [i,name] of ['water','stretch','meal','reminder','clock','settings'].entries())await crop(atlas,i*256,48,256,300,path.join(runtime,`icons/${name}.png`),32);
for(const [i,name] of ['paw','sparkle','separator'].entries())await crop(atlas,i*512,360,512,250,path.join(runtime,`decorations/${name}.png`));
for(const [i,name] of ['unchecked','checked','hover','disabled'].entries())await crop(toggle,i*543,0,543,724,path.join(runtime,`controls/${name}.png`),24);
