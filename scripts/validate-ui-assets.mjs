import sharp from 'sharp';
import path from 'node:path';
import { readdir } from 'node:fs/promises';

const root=path.resolve('assets/ui');
const files=[
  'generated/panel-frame.png','generated/ui-atlas.png','generated/toggle-states.png',
  ...['panel/frame.png',...['normal','hover','pressed','disabled'].map(n=>`buttons/${n}.png`),...['active','inactive','hover'].map(n=>`tabs/${n}.png`),...['water','stretch','meal','reminder','clock','settings'].map(n=>`icons/${n}.png`),...['unchecked','checked','hover','disabled'].map(n=>`controls/${n}.png`),...['paw','sparkle','separator'].map(n=>`decorations/${n}.png`)].map(n=>`runtime/${n}`),
];
let errors=0;
for(const rel of files){
  try{
    const file=path.join(root,rel),meta=await sharp(file).metadata();
    if(!meta.hasAlpha)throw new Error('missing RGBA alpha channel');
    const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let clear=0,solid=0;for(let i=3;i<data.length;i+=info.channels){if(data[i]===0)clear++;if(data[i]>200)solid++}
    if(!clear||!solid)throw new Error(`expected transparent and visible pixels, got ${clear} transparent/${solid} opaque`);
    console.log(`${rel} PASS (${meta.width}x${meta.height}, alpha)`);
  }catch(error){errors++;console.error(`${rel} FAIL: ${error.message}`)}
}
if(errors)throw new Error(`${errors} UI asset validation failure(s)`);
