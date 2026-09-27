import { emitTo, listen } from '@tauri-apps/api/event';
import { HabitScheduler, loadHabits, type Habit } from './habits';
import { loadNotificationSettings } from './notification-settings';

let startup:Promise<void>|undefined;

export function startPetServices(){
  if(startup)return startup;
  startup=(async()=>{
    const habits=loadHabits(localStorage);
    loadNotificationSettings(localStorage);
    if(import.meta.env.DEV)console.info('[HabitScheduler] loaded',habits.map(({id,name,type,nextTriggerAt})=>({id,name,type,nextTriggerAt:new Date(nextTriggerAt).toLocaleString()})));
    const scheduler=new HabitScheduler(localStorage,(habit,preview=false)=>{
      if(import.meta.env.DEV)console.info('[HabitScheduler] due; dispatching pet notification',habit.id,Date.now());
      void emitTo('pet','habit-notification',{habit,preview});
    },habits=>void emitTo('pet','habit-scheduler-state',habits));
    await Promise.all([
      listen<Habit[]>('habits-changed',event=>scheduler.update(event.payload)),
      listen('test-notification',()=>scheduler.triggerTest()),
    ]);
    scheduler.start();
  })();
  return startup;
}
