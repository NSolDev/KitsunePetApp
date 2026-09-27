export type PetPosition = { x:number; y:number };
export type PetSize = { width:number; height:number };
export type WorkArea = { position:PetPosition; size:PetSize };

export function draggedPetPosition(start:PetPosition,origin:PetPosition,cursor:PetPosition):PetPosition {
  return {x:start.x+cursor.x-origin.x,y:start.y+cursor.y-origin.y};
}

export function clampPetPosition(position:PetPosition,pet:PetSize,area:WorkArea):PetPosition {
  const {x,y}=area.position,{width,height}=area.size;
  return {
    x:Math.min(Math.max(position.x,x),Math.max(x,x+width-pet.width)),
    y:Math.min(Math.max(position.y,y),Math.max(y,y+height-pet.height)),
  };
}
