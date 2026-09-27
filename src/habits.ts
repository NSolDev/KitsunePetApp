import { reminderTypes, type ReminderType } from './reminder-catalog.ts';

export type HabitBase = { id:number; name:string; icon:string; enabled:boolean; category?:string; reminderType:ReminderType; messageMode:'default'|'custom'; customMessage?:string };
export type IntervalHabit = HabitBase & { type:'interval'; intervalMinutes:number; nextTriggerAt:number };
export type ScheduledHabit = HabitBase & { type:'scheduled'; scheduledTime:string; nextTriggerAt:number; triggeredAt?:number };
export type Habit = IntervalHabit | ScheduledHabit;
export type HabitStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'>;

export const HABITS_KEY='kitsune-tasks';
export const REST_WINDOW=30*60_000;
export const SCHEDULED_ACTIVE_WINDOW=5*60_000;

export const validTime=(value:string)=>{const match=/^(\d{2}):(\d{2})$/.exec(value);return !!match&&Number(match[1])<24&&Number(match[2])<60};

export function nextScheduledAt(time:string,from:number):number {
  const [hour,minute]=(validTime(time)?time:'09:00').split(':').map(Number);
  const date=new Date(from);date.setHours(hour,minute,0,0);
  if(date.getTime()<=from)date.setDate(date.getDate()+1);
  return date.getTime();
}

export function defaultHabits(now=Date.now()):Habit[]{return [
  {id:1,name:'Beber agua',type:'interval',intervalMinutes:60,nextTriggerAt:now+60*60_000,enabled:true,icon:'water',category:'drink_water',reminderType:'drink_water',messageMode:'default'},
  {id:2,name:'Estiramientos',type:'interval',intervalMinutes:45,nextTriggerAt:now+45*60_000,enabled:true,icon:'stretch',category:'stretch',reminderType:'stretch',messageMode:'default'},
  {id:3,name:'Comida',type:'scheduled',scheduledTime:'14:00',nextTriggerAt:nextScheduledAt('14:00',now),enabled:true,icon:'meal',reminderType:'eat',messageMode:'default'},
]}

export function inferLegacyReminderType(item:Record<string,unknown>):ReminderType {
  const value=`${String(item.category||'')} ${String(item.icon||'')} ${String(item.name||item.title||'')}`.toLowerCase();
  const matches:Record<string,ReminderType>={drink_water:'drink_water',water:'drink_water',stretch:'stretch',meal:'eat',eat:'eat',computer:'computer',think:'think',exercise:'exercise',gaming:'gaming_break',posture:'posture',eyes:'eye_rest',supplement:'supplement',medicine:'supplement',clean:'cleaning',study:'work_study',work:'work_study',break:'break',hobby:'hobby'};
  return Object.entries(matches).find(([key])=>value.includes(key))?.[1]||'encourage';
}

export function loadHabits(storage:HabitStorage,now=Date.now()):Habit[]{
  const saved=storage.getItem(HABITS_KEY);
  if(saved===null){const defaults=defaultHabits(now);storage.setItem(HABITS_KEY,JSON.stringify(defaults));return defaults}
  let parsed:unknown;
  try{parsed=JSON.parse(saved)}catch{return defaultHabits(now)}
  if(!Array.isArray(parsed))return defaultHabits(now);
  let migrated=false;
  const habits:Habit[]=parsed.flatMap<Habit>((item:Record<string,unknown>)=>{
    if(!item||typeof item!=='object'||typeof item.id!=='number')return [];
    const oldDue=Number(storage.getItem(`kitsune-next-${item.id}`))||0;
    const reminderType=(reminderTypes as readonly unknown[]).includes(item.reminderType)?item.reminderType as ReminderType:inferLegacyReminderType(item);
    const existingMessage=typeof item.customMessage==='string'?item.customMessage:typeof item.reminderMessage==='string'?item.reminderMessage:typeof item.message==='string'?item.message:undefined;
    const messageMode:'default'|'custom'=item.messageMode==='custom'||(!item.messageMode&&existingMessage)?'custom':'default';
    const base={id:item.id,name:String(item.name||item.title||'Hábito'),icon:String(item.icon||'reminder'),enabled:typeof item.enabled==='boolean'?item.enabled:true,...(typeof item.category==='string'?{category:item.category}:{}),reminderType,messageMode,...(messageMode==='custom'?{customMessage:existingMessage??String(item.customMessage||'')}:{})};
    if(item.reminderType!==reminderType||item.messageMode!==messageMode||(messageMode==='custom'&&item.customMessage!==base.customMessage))migrated=true;
    if(item.type==='interval'||item.kind==='interval'){
      const intervalMinutes=Math.max(1,Math.floor(Number(item.intervalMinutes||item.minutes)||60));
      const nextTriggerAt=Number(item.nextTriggerAt)||oldDue||now+intervalMinutes*60_000;
      if(item.type!=='interval'||item.title!==undefined||item.done!==undefined||item.minutes!==undefined)migrated=true;
      return [{...base,type:'interval' as const,intervalMinutes,nextTriggerAt}];
    }
    if(item.type==='scheduled'||item.kind==='fixed'){
      const candidate=typeof item.scheduledTime==='string'?item.scheduledTime:typeof item.time==='string'?item.time:'09:00';
      const scheduledTime=validTime(candidate)?candidate:'09:00';
      const nextTriggerAt=Number(item.nextTriggerAt)||oldDue||nextScheduledAt(scheduledTime,now);
      const triggeredAt=Number(item.triggeredAt)||undefined;
      if(item.type!=='scheduled'||item.title!==undefined||item.done!==undefined||item.time!==undefined)migrated=true;
      return [{...base,type:'scheduled' as const,scheduledTime,nextTriggerAt,...(triggeredAt?{triggeredAt}:{})}];
    }
    migrated=true;return [];
  });
  if(migrated)storage.setItem(HABITS_KEY,JSON.stringify(habits));
  return habits;
}

export function restState(habits:Habit[],now=Date.now()):'IDLE'|'SLEEP'{
  const next=Math.min(...habits.filter(h=>h.enabled).map(h=>h.nextTriggerAt),Infinity);
  return next-now>REST_WINDOW?'SLEEP':'IDLE';
}

export function evaluateHabits(habits:Habit[],now:number):{habits:Habit[];triggered:Habit[];nextWakeAt:number;changed:boolean}{
  let changed=false;const triggered:Habit[]=[];
  const next:Habit[]=habits.map((habit):Habit=>{
    if(!habit.enabled)return habit;
    if(habit.type==='interval'){
      if(habit.nextTriggerAt<=now){changed=true;const updated={...habit,nextTriggerAt:now+habit.intervalMinutes*60_000};triggered.push(updated);return updated}
      return habit;
    }
    if(habit.triggeredAt!==undefined){
      if(now>=habit.triggeredAt+SCHEDULED_ACTIVE_WINDOW){changed=true;const {triggeredAt:_,...finished}=habit;return finished}
      return habit;
    }
    if(habit.nextTriggerAt<=now){changed=true;const updated={...habit,triggeredAt:now,nextTriggerAt:nextScheduledAt(habit.scheduledTime,now)};triggered.push(updated);return updated}
    return habit;
  });
  const nextWakeAt=Math.min(...next.filter(h=>h.enabled).flatMap(h=>[...(h.type==='scheduled'&&h.triggeredAt!==undefined?[h.triggeredAt+SCHEDULED_ACTIVE_WINDOW]:[]),h.nextTriggerAt-REST_WINDOW>now?h.nextTriggerAt-REST_WINDOW:h.nextTriggerAt]),Infinity);
  return {habits:next,triggered,nextWakeAt,changed};
}

export function initializeSessionHabits(habits:Habit[],sessionStart:number):Habit[]{
  return habits.map((habit):Habit=>{
    if(habit.type==='interval')return habit.enabled?{...habit,nextTriggerAt:sessionStart+habit.intervalMinutes*60_000}:habit;
    if(habit.triggeredAt!==undefined||habit.nextTriggerAt<=sessionStart){const {triggeredAt:_,...scheduled}=habit;return {...scheduled,nextTriggerAt:nextScheduledAt(habit.scheduledTime,sessionStart)}}
    return habit;
  });
}

export class HabitScheduler {
  private habits:Habit[]=[];
  private timer:ReturnType<typeof setTimeout>|undefined;
  private running=false;
  private storage:HabitStorage;
  private announce:(habit:Habit,preview?:boolean)=>void;
  private onState:(habits:Habit[])=>void;
  constructor(storage:HabitStorage,announce:(habit:Habit,preview?:boolean)=>void,onState:(habits:Habit[])=>void){this.storage=storage;this.announce=announce;this.onState=onState}
  start(sessionStart=Date.now()){if(this.running)return;this.running=true;this.habits=initializeSessionHabits(loadHabits(this.storage,sessionStart),sessionStart);this.storage.setItem(HABITS_KEY,JSON.stringify(this.habits));this.tick()}
  update(habits:Habit[]){this.habits=habits;this.storage.setItem(HABITS_KEY,JSON.stringify(habits));if(this.running){if(this.timer)clearTimeout(this.timer);this.timer=undefined;this.tick()}}
  triggerTest(){const habit=this.habits.find(item=>item.enabled);if(habit)this.announce(habit,true)}
  stop(){this.running=false;if(this.timer)clearTimeout(this.timer);this.timer=undefined}
  private tick=()=>{
    if(!this.running)return;
    this.timer=undefined;
    const result=evaluateHabits(this.habits,Date.now());this.habits=result.habits;
    if(result.changed)this.storage.setItem(HABITS_KEY,JSON.stringify(this.habits));
    this.onState(this.habits);for(const habit of result.triggered)this.announce(habit);
    if(Number.isFinite(result.nextWakeAt))this.timer=setTimeout(this.tick,Math.max(0,result.nextWakeAt-Date.now()));
  };
}
