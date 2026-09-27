export const APP_WINDOW_WIDTH=620;
export const APP_WINDOW_HEIGHT=730;
export const PET_WINDOW_WIDTH=180;
export const PET_WINDOW_HEIGHT=180;
export const managementWindowSize=()=>({width:APP_WINDOW_WIDTH,height:APP_WINDOW_HEIGHT});

export function clampWindowPosition(position:{x:number;y:number},size:{width:number;height:number},area:{position:{x:number;y:number};size:{width:number;height:number}}){
  return {x:Math.min(Math.max(position.x,area.position.x),Math.max(area.position.x,area.position.x+area.size.width-size.width)),y:Math.min(Math.max(position.y,area.position.y),Math.max(area.position.y,area.position.y+area.size.height-size.height))};
}
