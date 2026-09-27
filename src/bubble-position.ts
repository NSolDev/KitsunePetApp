type Point={x:number;y:number};
type Size={width:number;height:number};
type Area={position:Point;size:Size};

export function positionSpeechBubble(pet:Point&Size,bubble:Size,area:Area,gap=8):Point&{side:'above'|'below'|'left'|'right'} {
  const left=area.position.x+gap,top=area.position.y+gap;
  const right=area.position.x+area.size.width-gap,bottom=area.position.y+area.size.height-gap;
  const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(value,Math.max(min,max)));
  const x=clamp(pet.x+(pet.width-bubble.width)/2,left,right-bubble.width);
  if(pet.y-bubble.height-gap>=area.position.y)return {x,y:pet.y-bubble.height-gap,side:'above'};
  if(pet.y+pet.height+gap+bubble.height<=area.position.y+area.size.height)return {x,y:pet.y+pet.height+gap,side:'below'};
  const rightSpace=area.position.x+area.size.width-(pet.x+pet.width),leftSpace=pet.x-area.position.x;
  const side=rightSpace>=leftSpace?'right':'left';
  return {x:clamp(side==='right'?pet.x+pet.width+gap:pet.x-bubble.width-gap,left,right-bubble.width),y:clamp(pet.y+(pet.height-bubble.height)/2,top,bottom-bubble.height),side};
}

export function petStageLayout(pet:Point&Size,bubble:Point&Size,scale:number){
  const x=Math.min(pet.x,bubble.x),y=Math.min(pet.y,bubble.y),right=Math.max(pet.x+pet.width,bubble.x+bubble.width),bottom=Math.max(pet.y+pet.height,bubble.y+bubble.height);
  return {x,y,width:Math.ceil((right-x)/scale),height:Math.ceil((bottom-y)/scale),petX:(pet.x-x)/scale,petY:(pet.y-y)/scale,bubbleX:(bubble.x-x)/scale,bubbleY:(bubble.y-y)/scale};
}
