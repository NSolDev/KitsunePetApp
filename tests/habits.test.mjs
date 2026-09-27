import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHabits, HabitScheduler, initializeSessionHabits, loadHabits, nextScheduledAt, REST_WINDOW, restState } from '../src/habits.ts';
import { PetStateController, habitMessage, resolveEventAnimation } from '../src/pet-controller.ts';
import { clampPetPosition, draggedPetPosition } from '../src/pet-position.ts';
import { managementWindowSize } from '../src/management-window.ts';
import { petStageLayout, positionSpeechBubble } from '../src/bubble-position.ts';
import { loadNotificationSettings, notificationPresentation } from '../src/notification-settings.ts';
import { PetAnimationRegistry, getDefaultMessage, personalities, reminderMessages, reminderTypes } from '../src/reminder-catalog.ts';
import { readFileSync } from 'node:fs';
import { loadUserName, saveUserName, startupGreeting } from '../src/user-profile.ts';

function storage(values = {}) {
  const data = new Map(Object.entries(values));
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key), data };
}

test('App Mode uses a fixed size for its content viewport',()=>assert.deepEqual(managementWindowSize(),{width:620,height:730}));

test('migrates legacy interval and fixed habits, retaining their due times and dropping completion', () => {
  const store = storage({
    'kitsune-tasks': JSON.stringify([
      { id: 1, title: 'Agua', kind: 'interval', minutes: 5, enabled: true, done: true, icon: 'water' },
      { id: 2, title: 'Comida', kind: 'fixed', time: '14:00', enabled: true, done: false, icon: 'meal' },
    ]),
    'kitsune-next-1': '5000', 'kitsune-next-2': '9000',
  });
  const [interval, scheduled] = loadHabits(store, 1000);
  assert.equal(interval.type, 'interval');
  assert.equal(interval.nextTriggerAt, 5000);
  assert.equal(interval.name, 'Agua');
  assert.equal('done' in interval, false);
  assert.equal(scheduled.type, 'scheduled');
  assert.equal(scheduled.scheduledTime, '14:00');
  assert.equal(scheduled.nextTriggerAt, 9000);
  assert.equal(JSON.parse(store.getItem('kitsune-tasks'))[0].type, 'interval');
});

test('resets a due interval from its trigger time instead of replaying missed intervals', () => {
  const result = evaluateHabits([{ id: 1, name: 'Water', icon: 'water', enabled: true, type: 'interval', intervalMinutes: 5, nextTriggerAt: 1000 }], 20000);
  assert.equal(result.triggered.length, 1);
  assert.equal(result.habits[0].nextTriggerAt, 320000);
  assert.equal(evaluateHabits(result.habits, 20001).triggered.length, 0);
});

test('new session starts enabled repeating habits fresh and skips missed fixed-time occurrences',()=>{
  const start=new Date(2025,0,1,14,2).getTime(),habits=[
    {id:1,name:'Water',icon:'water',enabled:true,type:'interval',intervalMinutes:60,nextTriggerAt:start-8*60*60_000},
    {id:2,name:'Stretch',icon:'stretch',enabled:true,type:'interval',intervalMinutes:45,nextTriggerAt:start-60_000},
    {id:3,name:'Off',icon:'reminder',enabled:false,type:'interval',intervalMinutes:10,nextTriggerAt:start-60_000},
    {id:4,name:'Lunch',icon:'meal',enabled:true,type:'scheduled',scheduledTime:'14:00',nextTriggerAt:start-2*60_000},
  ];
  const fresh=initializeSessionHabits(habits,start);
  assert.deepEqual(fresh.map(h=>h.nextTriggerAt),[start+60*60_000,start+45*60_000,start-60_000,nextScheduledAt('14:00',start)]);
  assert.equal(evaluateHabits(fresh,start).triggered.length,0);
});

test('user name persists and greeting uses local morning, afternoon and night ranges',()=>{
  const store=storage();assert.equal(loadUserName(store),'');assert.equal(saveUserName(store,' Sol '),'Sol');assert.equal(loadUserName(store),'Sol');
  assert.equal(startupGreeting('Sol','es',new Date(2025,0,1,5,3)),'Buenos días, Sol\nSon las 05:03');
  assert.equal(startupGreeting('Sol','es',new Date(2025,0,1,12,0)),'Buenas tardes, Sol\nSon las 12:00');
  assert.equal(startupGreeting('Sol','es',new Date(2025,0,1,20,9)),'Buenas noches, Sol\nSon las 20:09');
  assert.equal(startupGreeting('Sol','en',new Date(2025,0,1,4,7)),'Good evening, Sol\nIt’s 04:07');
});

test('scheduled occurrence triggers once, stays active five minutes, then is cleared for tomorrow', () => {
  const due = [{ id: 2, name: 'Lunch', icon: 'meal', enabled: true, type: 'scheduled', scheduledTime: '14:00', nextTriggerAt: 1000 }];
  const fired = evaluateHabits(due, 1000);
  assert.equal(fired.triggered.length, 1);
  assert.equal(fired.habits[0].triggeredAt, 1000);
  assert.equal(evaluateHabits(fired.habits, 2000).triggered.length, 0);
  const finished = evaluateHabits(fired.habits, 301001);
  assert.equal(finished.triggered.length, 0);
  assert.equal('triggeredAt' in finished.habits[0], false);
  assert.ok(finished.habits[0].nextTriggerAt > 301001);
});

test('clamps the complete pet window to an offset work area', () => {
  assert.deepEqual(clampPetPosition({ x: -400, y: 2000 }, { width: 180, height: 180 }, {
    position: { x: 80, y: 30 }, size: { width: 1840, height: 1010 },
  }), { x: 80, y: 860 });
  assert.deepEqual(clampPetPosition({ x: 5000, y: -200 }, { width: 180, height: 180 }, {
    position: { x: 80, y: 30 }, size: { width: 1840, height: 1010 },
  }), { x: 1740, y: 30 });
});

test('maps physical cursor movement to the pet window position', () => {
  assert.deepEqual(draggedPetPosition({ x: 400, y: 300 }, { x: 1000, y: 500 }, { x: 1120, y: 740 }), { x: 520, y: 540 });
});

test('fires an interval once at five minutes and persists its next occurrence', () => {
  const now=Date.UTC(2025,0,1),habit={id:1,name:'Beber agua',icon:'water',enabled:true,type:'interval',intervalMinutes:5,nextTriggerAt:now+300_000};
  assert.equal(evaluateHabits([habit],now+299_999).triggered.length,0);
  const fired=evaluateHabits([habit],now+300_000);
  assert.equal(fired.triggered.length,1);
  assert.equal(fired.habits[0].nextTriggerAt,now+600_000);
  assert.equal(evaluateHabits(fired.habits,now+300_001).triggered.length,0);
});

test('development test trigger uses the scheduler notification callback without consuming the habit', () => {
  const start=Date.now(),habit={id:1,name:'Beber agua',icon:'water',enabled:true,type:'interval',intervalMinutes:5,nextTriggerAt:9999999999999},sent=[];
  const store=storage({'kitsune-tasks':JSON.stringify([habit])}),scheduler=new HabitScheduler(store,(item,preview)=>sent.push({item,preview}),()=>{});
  scheduler.start(start);
  scheduler.triggerTest();
  scheduler.stop();
  assert.equal(sent.length,1);
  assert.equal(sent[0].item.id,habit.id);
  assert.equal(sent[0].item.nextTriggerAt,start+300_000);
  assert.equal(JSON.parse(store.getItem('kitsune-tasks'))[0].nextTriggerAt,start+300_000);
  assert.equal(sent[0].preview,true);
});

test('fires a scheduled occurrence once and resets it for the next local day', () => {
  const start=new Date(2025,0,1,13,59).getTime(),due=nextScheduledAt('14:00',start),habit={id:2,name:'Comida',icon:'meal',enabled:true,type:'scheduled',scheduledTime:'14:00',nextTriggerAt:due};
  assert.equal(evaluateHabits([habit],due-1).triggered.length,0);
  const fired=evaluateHabits([habit],due);
  assert.equal(fired.triggered.length,1);
  assert.equal(fired.habits[0].nextTriggerAt,nextScheduledAt('14:00',due));
  assert.equal(evaluateHabits(fired.habits,due+60_000).triggered.length,0);
});

test('positions the speech bubble in the work area and flips below when top space is short', () => {
  const area={position:{x:0,y:0},size:{width:1000,height:800}},bubble={width:280,height:120};
  assert.deepEqual(positionSpeechBubble({x:450,y:350,width:180,height:180},bubble,area),{x:400,y:222,side:'above'});
  assert.deepEqual(positionSpeechBubble({x:450,y:10,width:180,height:180},bubble,area),{x:400,y:198,side:'below'});
  const right=positionSpeechBubble({x:940,y:350,width:50,height:80},bubble,area);
  assert.ok(right.x>=8&&right.x+bubble.width<=992);
});

test('expanded Pet stage keeps the pet at the same physical screen anchor',()=>{
  const pet={x:1500,y:760,width:180,height:180},bubble={x:1460,y:650,width:260,height:90},layout=petStageLayout(pet,bubble,1.5);
  assert.equal(layout.x+layout.petX*1.5,pet.x);assert.equal(layout.y+layout.petY*1.5,pet.y);
  assert.equal(layout.x+layout.bubbleX*1.5,bubble.x);assert.equal(layout.y+layout.bubbleY*1.5,bubble.y);
  assert.ok(layout.width>=((pet.x+pet.width-layout.x)/1.5));assert.ok(layout.height>=((pet.y+pet.height-layout.y)/1.5));
});

test('speech bubble chooses a visible side when vertical space is insufficient',()=>{
  const area={position:{x:0,y:0},size:{width:1000,height:800}},bubble={width:280,height:500};
  assert.equal(positionSpeechBubble({x:0,y:350,width:80,height:80},bubble,area).side,'right');
  assert.equal(positionSpeechBubble({x:940,y:350,width:50,height:80},bubble,area).side,'left');
});

test('automatic pet rest uses the global earliest event and wakes at the 30-minute threshold', () => {
  const start=Date.UTC(2025,0,1),stretch={id:1,name:'Stretching',category:'stretch',icon:'stretch',reminderType:'stretch',messageMode:'default',enabled:true,type:'interval',intervalMinutes:45,nextTriggerAt:start+45*60_000};
  assert.equal(restState([],start),'SLEEP');
  assert.equal(restState([stretch],start),'SLEEP');
  assert.equal(evaluateHabits([stretch],start).nextWakeAt,start+15*60_000);
  assert.equal(restState([stretch],start+14*60_000+59_000),'SLEEP');
  assert.equal(restState([stretch],start+15*60_000),'IDLE');
  assert.equal(evaluateHabits([stretch],start+15*60_000).nextWakeAt,stretch.nextTriggerAt);
  const scheduled={id:2,name:'Comida',icon:'meal',enabled:true,type:'scheduled',scheduledTime:'12:45',nextTriggerAt:start+45*60_000};
  assert.equal(restState([scheduled],start),'SLEEP');
  assert.equal(evaluateHabits([scheduled],start).nextWakeAt,start+15*60_000);
  assert.equal(restState([scheduled],start+15*60_000),'IDLE');
  assert.equal(restState([stretch],start+44*60_000+59_000),'IDLE');
  const fired=evaluateHabits([stretch],stretch.nextTriggerAt);
  const controller=new PetStateController(fired.habits);
  controller.notify(fired.triggered[0],'es',stretch.nextTriggerAt);
  assert.equal(controller.state.type,'event');
  assert.equal(controller.state.animation,'stretch');
  assert.equal(controller.state.message,'Vamos a estirar un poco.');
  controller.finishEvent(controller.state.sequence,'es',stretch.nextTriggerAt+8000);
  assert.equal(controller.stateAt(stretch.nextTriggerAt+8000).type,'rest');
  assert.equal(controller.stateAt(stretch.nextTriggerAt+8000).animation,'sleep');
});

test('every reminder type has a registered animation and all personality/locale messages', () => {
  const manifest=JSON.parse(readFileSync(new URL('../assets/pet/manifest.json',import.meta.url),'utf8'));
  for(const type of reminderTypes){assert.ok(manifest[PetAnimationRegistry[type]],`missing animation for ${type}`);for(const locale of ['es','en'])for(const personality of personalities)assert.ok(reminderMessages[locale][personality][type]?.trim(),`missing ${locale}/${personality}/${type}`)}
  assert.equal(reminderTypes.length,16);
});

test('personality and custom/default reminder messages resolve independently', () => {
  assert.equal(getDefaultMessage('calm','drink_water','es'),'Es hora de beber agua.');
  assert.equal(getDefaultMessage('sarcastic','stretch','es'),'Esa espalda no se va a estirar sola.');
  assert.equal(getDefaultMessage('sweet','eye_rest','en'),'Rest those eyes for a moment ✨');
  const habit={reminderType:'stretch',messageMode:'default'};
  assert.notEqual(habitMessage(habit,'es','calm'),habitMessage(habit,'es','sarcastic'));
  const custom={...habit,messageMode:'custom',customMessage:'Mi mensaje exacto'};
  assert.equal(habitMessage(custom,'es','calm'),habitMessage(custom,'es','sarcastic'));
  assert.equal(habitMessage({...habit,reminderType:'drink_water'},'es','calm'),getDefaultMessage('calm','drink_water','es'));
  assert.equal(habitMessage({...custom,reminderType:'drink_water'},'es','calm'),'Mi mensaje exacto');
});

test('legacy custom reminder copy and explicit modern reminder fields survive migration',()=>{
  const custom='No olvides mi nota';const store=storage({'kitsune-tasks':JSON.stringify([{id:17,title:'Mi rutina',kind:'interval',minutes:25,message:custom}])});
  const [migrated]=loadHabits(store,1000);assert.equal(migrated.reminderType,'encourage');assert.equal(migrated.messageMode,'custom');assert.equal(migrated.customMessage,custom);
  const modern=storage({'kitsune-tasks':JSON.stringify([{id:18,name:'Creatina',icon:'reminder',enabled:true,type:'interval',intervalMinutes:10,nextTriggerAt:20,reminderType:'supplement',messageMode:'custom',customMessage:'A medida'}])});
  assert.equal(loadHabits(modern,10)[0].reminderType,'supplement');assert.equal(loadHabits(modern,10)[0].customMessage,'A medida');
});

test('multiple habits use the earliest enabled next event; DND only suppresses presentation', () => {
  const now=Date.UTC(2025,0,1),habits=[
    {id:1,name:'Water',icon:'water',enabled:true,type:'interval',intervalMinutes:60,nextTriggerAt:now+60*60_000},
    {id:2,name:'Stretch',icon:'stretch',enabled:true,type:'interval',intervalMinutes:45,nextTriggerAt:now+45*60_000},
    {id:3,name:'Posture',icon:'reminder',enabled:true,type:'interval',intervalMinutes:20,nextTriggerAt:now+20*60_000},
  ];
  assert.equal(restState(habits,now),'IDLE');
  const controller=new PetStateController(habits);
  controller.setDoNotDisturb(true);
  controller.notify(habits[2],'es',now+20*60_000);
  assert.equal(controller.state.type,'rest');
  const afterPosture=evaluateHabits(habits,now+20*60_000);
  controller.updateHabits(afterPosture.habits);
  assert.equal(controller.state.animation,'idle');
  assert.equal(restState(afterPosture.habits,now+20*60_000),'IDLE');
});

test('notification settings migrate missing values and clamp volume',()=>{
  const store=storage();
  assert.deepEqual(loadNotificationSettings(store),{dnd:false,soundEnabled:true,volume:70,sound:'soft'});
  assert.equal(store.getItem('kitsune-dnd'),'false');
  assert.equal(store.getItem('kitsune-notification-sound-enabled'),'true');
  assert.deepEqual(loadNotificationSettings(storage({'kitsune-dnd':'true','kitsune-notification-sound-enabled':'false','kitsune-notification-volume':'140','kitsune-notification-sound':'pixel'})),{dnd:true,soundEnabled:false,volume:100,sound:'pixel'});
});

test('DND suppresses real presentation but explicit notification previews bypass it',()=>{
  assert.deepEqual(notificationPresentation(false,true),{visual:true,audio:true});
  assert.deepEqual(notificationPresentation(false,false),{visual:true,audio:false});
  assert.deepEqual(notificationPresentation(true,true),{visual:false,audio:false});
  assert.deepEqual(notificationPresentation(true,false),{visual:false,audio:false});
  assert.deepEqual(notificationPresentation(true,true,true),{visual:true,audio:true});
});

test('explicit notification preview presents even during DND without touching habit timing',()=>{
  const habit={id:1,name:'Water',icon:'water',enabled:true,type:'interval',intervalMinutes:5,nextTriggerAt:20_000};
  const controller=new PetStateController([habit]);controller.setDoNotDisturb(true);controller.notify(habit,'en',1000,'calm',true);
  assert.equal(controller.state.type,'event');assert.equal(controller.state.preview,true);
  assert.equal(habit.nextTriggerAt,20_000);
  controller.finishEvent(controller.state.sequence,'en',2000);
  assert.equal(controller.state.type,'rest');
});

test('affection and dragging hold notifications in order, then resume automatic behavior', () => {
  const now=Date.UTC(2025,0,1),habit={id:1,name:'Stretch',icon:'stretch',enabled:true,type:'interval',intervalMinutes:45,nextTriggerAt:now+45*60_000};
  const controller=new PetStateController([habit]);
  controller.beginClick();
  controller.notify(habit,'en',now);
  assert.equal(controller.state.type,'rest');
  controller.pet();
  assert.equal(controller.state.type,'affection');
  controller.finishAffection('en',now+1000);
  assert.equal(controller.state.type,'event');
  const active=controller.state;
  controller.finishEvent(active.sequence,'en',now+6000);
  assert.equal(controller.stateAt(now+6000).animation,'sleep');
  controller.beginDrag();
  controller.notify(habit,'en',now+7000);
  assert.equal(controller.state.type,'rest');
  controller.endDrag('en',now+8000);
  assert.equal(controller.state.type,'event');
});

test('startup greeting uses the same serial pet message queue as reminders',()=>{
  const habit={id:1,name:'Stretch',icon:'stretch',enabled:true,type:'interval',intervalMinutes:45,nextTriggerAt:100000},controller=new PetStateController([habit]);
  controller.greet('Buenos días, Sol');controller.notify(habit,'es',1000);
  assert.equal(controller.state.type,'greeting');assert.equal(controller.state.message,'Buenos días, Sol');
  controller.finishGreeting('es',2000);assert.equal(controller.state.type,'event');assert.equal(controller.state.habit.id,habit.id);
});
