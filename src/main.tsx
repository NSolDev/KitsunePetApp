import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import { availableMonitors, cursorPosition, getAllWindows, getCurrentWindow, monitorFromPoint, PhysicalPosition, PhysicalSize, primaryMonitor, LogicalSize } from '@tauri-apps/api/window';
import { animationManifest, animationSources, type PetAnimation } from './pet-state';
import { PetStateController, type PetControllerState } from './pet-controller';
import waterIcon from '../assets/ui/runtime/icons/water.png';
import stretchIcon from '../assets/ui/runtime/icons/stretch.png';
import mealIcon from '../assets/ui/runtime/icons/meal.png';
import reminderIcon from '../assets/ui/runtime/icons/reminder.png';
import clockIcon from '../assets/ui/runtime/icons/clock.png';
import settingsIcon from '../assets/ui/runtime/icons/settings.png';
import { loadHabits, nextScheduledAt, type Habit } from './habits';
import { PetAnimationRegistry, getDefaultMessage, reminderLabels, reminderTypes, personalities, personalitiesLabels, type Personality, type ReminderType } from './reminder-catalog';
import { interactionCategories, pickInteractionMessage, type InteractionCategory } from './interaction-messages';
import { habitTemplates } from './habit-templates';
import { clampWindowPosition, managementWindowSize } from './management-window';
import { clampPetPosition, draggedPetPosition } from './pet-position';
import { petStageLayout, positionSpeechBubble } from './bubble-position';
import { startPetServices } from './app-services';
import { loadNotificationSettings, notificationPresentation, notificationSounds, saveNotificationSettings, type NotificationSettings } from './notification-settings';
import { notificationAudio } from './notification-audio';
import { loadUserName, saveUserName, startupGreeting } from './user-profile';
import './style.css';
import './sprite.css';
import './mode.css';

type BubbleSide='above'|'below'|'left'|'right';
type PetBubbleLayout={width:number;height:number;petX:number;petY:number;bubbleX:number;bubbleY:number;side:BubbleSide};

function getCurrentPersonality():Personality{const value=localStorage.getItem('kitsune-personality');return (personalities as readonly string[]).includes(value||'')?value as Personality:'calm'}

function SpriteAnimator({animation,loop=false}:{animation:PetAnimation;loop?:boolean}) {
  const [frame,setFrame]=useState(0),meta=animationManifest[animation],loopStart='loopStart'in meta?meta.loopStart:0;
  useEffect(()=>{setFrame(0);let current=0,timer:number;const durations='frameDurationsMs'in meta?meta.frameDurationsMs:undefined;const advance=()=>{timer=window.setTimeout(()=>{let next=current+1;if(animation==='sleep'&&next>=meta.frames)next=loopStart;else if(next>=meta.frames){if(loop||meta.loop)next=loopStart;else return}current=next;setFrame(current);advance()},durations?.[current]??1000/meta.fps)};advance();return()=>clearTimeout(timer)},[animation,loop]);
  return <span className="sprite" style={{backgroundImage:`url('${animationSources[animation]}')`,backgroundPosition:`-${frame*meta.frameWidth}px 0`}}/>;
}

function resolvePetAnimation(animation:unknown):PetAnimation {
  if(typeof animation==='string'&&Object.prototype.hasOwnProperty.call(animationSources,animation))return animation as PetAnimation;
  if(import.meta.env.DEV)console.warn('[PetAnimation] unknown animation; using idle',animation);
  return 'idle';
}

function Pet() {
  const win=getCurrentWindow();
  const controllerRef=useRef<PetStateController|null>(null);
  if(!controllerRef.current){controllerRef.current=new PetStateController(loadHabits(localStorage));controllerRef.current.setDoNotDisturb(loadNotificationSettings(localStorage).dnd)}
  const controller=controllerRef.current;
  const [state,setState]=useState<PetControllerState>(()=>controller.state),[petPositionReady,setPetPositionReady]=useState(false),[bubbleLayout,setBubbleLayout]=useState<PetBubbleLayout|null>(null),[bubblePositionedFor,setBubblePositionedFor]=useState('');
  const petElement=useRef<HTMLElement>(null),bubbleElement=useRef<HTMLDivElement>(null),bubbleLayoutRef=useRef<PetBubbleLayout|null>(null);
  const message=state.type==='event'||state.type==='affection'||state.type==='greeting'?state.message:'';
  const updateBubbleLayout=(layout:PetBubbleLayout|null)=>{bubbleLayoutRef.current=layout;setBubbleLayout(layout)};
  const petScreenRect=async()=>{const element=petElement.current;if(!element)return null;const [position,scale]=await Promise.all([win.outerPosition(),win.scaleFactor()]),rect=element.getBoundingClientRect();return{x:position.x+Math.round(rect.x*scale),y:position.y+Math.round(rect.y*scale),width:Math.round(rect.width*scale),height:Math.round(rect.height*scale)}};
  const sessionStarted=useRef(false);
  const clickTimer=useRef<number|undefined>(undefined);
  const bubbleTimer=useRef<number|undefined>(undefined);
  const pointer=useRef<{x:number;y:number;id:number;drag:boolean;ready:Promise<{position:PhysicalPosition;cursor:PhysicalPosition}>;pending:boolean;processing?:Promise<void>}|null>(null);
  useEffect(()=>{
    document.documentElement.classList.add('pet-window'); document.body.classList.add('pet-window');
    void win.setAlwaysOnTop(localStorage.getItem('kitsune-always-on-top')!=='false');
    void(async()=>{try{const monitors=await availableMonitors();if(!monitors.length)return;const size=await win.outerSize(),logical=size.toLogical(await win.scaleFactor());let saved:{x:number;y:number}|null=null;try{const value=JSON.parse(localStorage.getItem('kitsune-pet-position')||'null');if(Number.isFinite(value?.x)&&Number.isFinite(value?.y))saved=value}catch{}const savedMonitor=saved?await monitorFromPoint(saved.x+size.width/2,saved.y+size.height/2):null;const monitor=savedMonitor||await primaryMonitor()||monitors[0];if(!monitor)return;const petSize=new PhysicalSize(Math.round(logical.width*monitor.scaleFactor),Math.round(logical.height*monitor.scaleFactor));const area=monitor.workArea;const wanted=saved&&savedMonitor?saved:{x:area.position.x+area.size.width-petSize.width-16,y:area.position.y+area.size.height-petSize.height-16};const bounded=clampPetPosition(wanted,petSize,area);await win.setPosition(new PhysicalPosition(bounded.x,bounded.y));localStorage.setItem('kitsune-pet-position',JSON.stringify(bounded))}catch(error){if(import.meta.env.DEV)console.warn('[PetPosition] startup placement failed',error)}finally{setPetPositionReady(true)}})();
    const unNotification=listen<{habit:Habit;preview?:boolean}>('habit-notification',event=>{const {habit,preview=false}=event.payload,settings=loadNotificationSettings(localStorage);if(!notificationPresentation(settings.dnd,settings.soundEnabled,preview).visual)return;const value=localStorage.getItem('kitsune-personality');const personality=(personalities as readonly string[]).includes(value||'')?value as Personality:'calm';controller.notify(habit,localStorage.getItem('kitsune-language')||'es',Date.now(),personality,preview);setState(controller.state)});
    const unSchedulerState=listen<Habit[]>('habit-scheduler-state',event=>{controller.updateHabits(event.payload);setState(controller.state)});
    const unDnd=listen<boolean>('dnd-changed',event=>{controller.setDoNotDisturb(event.payload);setState(controller.state);if(event.payload)clearTimeout(bubbleTimer.current)});
    void Promise.all([unNotification,unSchedulerState,unDnd]);
    return()=>{document.documentElement.classList.remove('pet-window');document.body.classList.remove('pet-window');clearTimeout(clickTimer.current);clearTimeout(bubbleTimer.current);void unNotification.then(f=>f());void unSchedulerState.then(f=>f());void unDnd.then(f=>f())};
  },[]);

  const beginSession=(name:string)=>{if(!petPositionReady||sessionStarted.current||!name.trim())return;sessionStarted.current=true;controller.greet(startupGreeting(name,localStorage.getItem('kitsune-language')||'es'));setState(controller.state);void startPetServices()};
  useEffect(()=>{if(petPositionReady)beginSession(loadUserName(localStorage))},[petPositionReady]);
  useEffect(()=>{const un=listen<string>('user-name-saved',event=>beginSession(event.payload));return()=>{void un.then(f=>f())}},[petPositionReady]);

  useEffect(()=>{
    if(!petPositionReady)return;let canceled=false;
    void(async()=>{
      try{
        if(!message){if(!bubbleLayoutRef.current){setBubblePositionedFor('');return}const pet=await petScreenRect();if(!pet)return;await Promise.all([win.setSize(new LogicalSize(180,180)),win.setPosition(new PhysicalPosition(pet.x,pet.y))]);updateBubbleLayout(null);setBubblePositionedFor('');return}
        const content=bubbleElement.current,pet=await petScreenRect();if(!content||!pet)return;
        const center={x:pet.x+pet.width/2,y:pet.y+pet.height/2},monitors=await availableMonitors();let monitor=await monitorFromPoint(center.x,center.y);if(!monitor&&monitors.length)monitor=monitors[0];if(!monitor)monitor=await primaryMonitor();if(!monitor)return;
        const scale=monitor.scaleFactor;content.style.maxWidth=`${Math.max(48,Math.min(248,Math.floor(monitor.workArea.size.width/scale)-32))}px`;
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));if(canceled)return;
        const rect=content.getBoundingClientRect(),bubbleSize=new PhysicalSize(Math.ceil(rect.width*scale),Math.ceil(rect.height*scale)),place=positionSpeechBubble(pet,bubbleSize,monitor.workArea),layout=petStageLayout(pet,{...place,...bubbleSize},scale);
        await Promise.all([win.setSize(new LogicalSize(layout.width,layout.height)),win.setPosition(new PhysicalPosition(layout.x,layout.y))]);if(canceled)return;updateBubbleLayout({...layout,side:place.side});setBubblePositionedFor(message);
      }catch(error){if(import.meta.env.DEV)console.error('[PetStage] message layout failed',error)}
    })();return()=>{canceled=true};
  },[message,petPositionReady]);

  useEffect(()=>{
    if(state.type!=='event')return;
    const settings=loadNotificationSettings(localStorage);
    if(notificationPresentation(settings.dnd,settings.soundEnabled,state.preview).audio)void notificationAudio.play(settings.sound,settings.volume).catch(error=>{if(import.meta.env.DEV)console.warn('[NotificationAudio] playback failed',error)});
  },[state.type,state.type==='event'?state.sequence:0]);

  useEffect(()=>{
    if(state.type!=='event'&&state.type!=='affection'&&state.type!=='greeting')return;
    clearTimeout(bubbleTimer.current);
    const message=state.message,eventSequence=state.type==='event'?state.sequence:undefined;
    const duration=eventSequence!==undefined?Math.max(5000,Math.min(8000,1600+message.length*65)):Math.max(4000,Math.min(7000,1800+message.length*55));
    bubbleTimer.current=window.setTimeout(()=>{if(eventSequence!==undefined)controller.finishEvent(eventSequence,localStorage.getItem('kitsune-language')||'es');else if(state.type==='greeting')controller.finishGreeting(localStorage.getItem('kitsune-language')||'es');else controller.finishAffection(localStorage.getItem('kitsune-language')||'es');setState(controller.state)},duration);
  },[state.type,state.type==='event'?state.sequence:state.type==='affection'||state.type==='greeting'?state.message:'',controller]);

  useEffect(()=>{
    if(!import.meta.env.DEV)return;
    const debug={animate:(animation:PetAnimation)=>{controller.debug(animation);setState(controller.state)},previewReminderType:(type:ReminderType)=>{controller.debug(PetAnimationRegistry[type]);setState(controller.state)},previewInteraction:(personality:Personality,category:InteractionCategory)=>{controller.resetDebug(localStorage.getItem('kitsune-language')||'es');controller.pet(localStorage.getItem('kitsune-language')||'es',personality,category);setState(controller.state)},affection:()=>{controller.resetDebug(localStorage.getItem('kitsune-language')||'es');controller.pet(localStorage.getItem('kitsune-language')||'es',getCurrentPersonality());setState(controller.state)},reset:()=>{controller.resetDebug(localStorage.getItem('kitsune-language')||'es');setState(controller.state)},testNotification:()=>void emit('dev-test-notification',null)};
    (window as Window&{kitsunePetDebug?:typeof debug}).kitsunePetDebug=debug;
    return()=>{delete (window as Window&{kitsunePetDebug?:typeof debug}).kitsunePetDebug};
  },[controller]);

  const openMain=async()=>{
    clearTimeout(clickTimer.current);clickTimer.current=undefined;
    const main=(await getAllWindows()).find(w=>w.label==='main');if(!main)return;
    const [petBounds,previousPosition,monitors]=await Promise.all([petScreenRect(),main.outerPosition(),availableMonitors()]);if(!petBounds)return;
    const center={x:petBounds.x+petBounds.width/2,y:petBounds.y+petBounds.height/2};
    const monitor=await monitorFromPoint(center.x,center.y)||await primaryMonitor()||monitors[0];if(!monitor)return;
    const workArea=monitor.workArea,scale=monitor.scaleFactor,requested=managementWindowSize();
    const logicalWidth=Math.min(requested.width,Math.floor(workArea.size.width/scale)),logicalHeight=Math.min(requested.height,Math.floor(workArea.size.height/scale));
    if(await main.isMaximized())await main.unmaximize();await main.setResizable(false);await main.setMaximizable(false);await main.unminimize();await main.setPosition(new PhysicalPosition(workArea.position.x,workArea.position.y));await main.setSize(new LogicalSize(logicalWidth,logicalHeight));
    const actualSize=await main.outerSize(),oldCenter={x:previousPosition.x+actualSize.width/2,y:previousPosition.y+actualSize.height/2};
    const oldPositionInside=oldCenter.x>=workArea.position.x&&oldCenter.x<workArea.position.x+workArea.size.width&&oldCenter.y>=workArea.position.y&&oldCenter.y<workArea.position.y+workArea.size.height;
    const preferred=oldPositionInside?previousPosition:{x:workArea.position.x+(workArea.size.width-actualSize.width)/2,y:workArea.position.y+(workArea.size.height-actualSize.height)/2};
    const bounded=clampWindowPosition(preferred,actualSize,workArea);await main.setPosition(new PhysicalPosition(bounded.x,bounded.y));await main.show();await main.setFocus();
  };
  const down=(e:PointerEvent<HTMLElement>)=>{if(e.button!==0||(e.target as HTMLElement).closest('button'))return;controller.beginClick();e.currentTarget.setPointerCapture(e.pointerId);pointer.current={x:e.screenX,y:e.screenY,id:e.pointerId,drag:false,ready:Promise.all([win.outerPosition(),cursorPosition()]).then(([position,cursor])=>({position,cursor})),pending:false}};
  const applyDrag=(p:NonNullable<typeof pointer.current>)=>{p.pending=true;if(!p.processing)p.processing=(async()=>{while(p.pending&&pointer.current===p){p.pending=false;const [{position:start,cursor:origin},cursor]=await Promise.all([p.ready,cursorPosition()]);if(pointer.current!==p)return;const wanted=draggedPetPosition(start,origin,cursor),size=await win.outerSize(),logical=size.toLogical(await win.scaleFactor()),center={x:wanted.x+size.width/2,y:wanted.y+size.height/2},monitors=await availableMonitors();let monitor=await monitorFromPoint(center.x,center.y);if(!monitor&&monitors.length)monitor=monitors.reduce((nearest,candidate)=>{const distance=(m:typeof candidate)=>{const dx=Math.max(m.position.x-center.x,0,center.x-(m.position.x+m.size.width));const dy=Math.max(m.position.y-center.y,0,center.y-(m.position.y+m.size.height));return dx*dx+dy*dy};return distance(candidate)<distance(nearest)?candidate:nearest});if(monitor){const targetSize=new PhysicalSize(Math.round(logical.width*monitor.scaleFactor),Math.round(logical.height*monitor.scaleFactor)),bounded=clampPetPosition(wanted,targetSize,monitor.workArea),current=await win.outerPosition();if(current.x!==bounded.x||current.y!==bounded.y)await win.setPosition(new PhysicalPosition(bounded.x,bounded.y))}}})().finally(()=>{p.processing=undefined});return p.processing};
  const move=(e:PointerEvent)=>{const p=pointer.current;if(!p||p.id!==e.pointerId)return;if(!p.drag&&Math.hypot(e.screenX-p.x,e.screenY-p.y)>5){p.drag=true;controller.beginDrag();controller.cancelClick(localStorage.getItem('kitsune-language')||'es');clearTimeout(clickTimer.current);clickTimer.current=undefined}if(p.drag)void applyDrag(p)};
  const up=(e:PointerEvent,canceled=false)=>{const p=pointer.current;if(!p||p.id!==e.pointerId)return;void(async()=>{if(p.drag){await applyDrag(p);const position=await petScreenRect();if(position)localStorage.setItem('kitsune-pet-position',JSON.stringify({x:position.x,y:position.y}))}pointer.current=null;if(p.drag){controller.endDrag(localStorage.getItem('kitsune-language')||'es');setState(controller.state);return}if(canceled){controller.cancelClick(localStorage.getItem('kitsune-language')||'es');setState(controller.state);return}if(clickTimer.current){clearTimeout(clickTimer.current);clickTimer.current=undefined;controller.cancelClick(localStorage.getItem('kitsune-language')||'es');setState(controller.state);void openMain();return}clickTimer.current=window.setTimeout(()=>{clickTimer.current=undefined;controller.pet(localStorage.getItem('kitsune-language')||'es',getCurrentPersonality());setState(controller.state)},260)})()};
  const animation=resolvePetAnimation(state.type==='event'||state.type==='debug'?state.animation:state.type==='affection'?'interaction':state.type==='greeting'?'idle':state.animation);
  return <main className="pet-stage" style={{width:bubbleLayout?.width??180,height:bubbleLayout?.height??180}}>
    {message&&<div ref={bubbleElement} className={`pet-speech-bubble speech-bubble-${bubbleLayout?.side??'above'}`} style={{left:bubbleLayout?.bubbleX??0,top:bubbleLayout?.bubbleY??0,visibility:bubblePositionedFor===message?'visible':'hidden'}}>{message}</div>}
    <main ref={petElement} className="desktop-pet" style={{left:bubbleLayout?.petX??0,top:bubbleLayout?.petY??0}} onContextMenu={e=>e.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e=>up(e,true)}>
      <SpriteAnimator key={state.type==='event'?`${animation}-${state.sequence}`:animation} animation={animation} loop={Boolean(message)}/>
    </main>
  </main>;
}

const iconFiles={water:waterIcon,stretch:stretchIcon,meal:mealIcon,reminder:reminderIcon,clock:clockIcon,settings:settingsIcon};
const words={
  es:{tasks:'Mis hábitos',options:'Opciones',add:'Añadir hábito',empty:'No tienes hábitos todavía',emptyRepeating:'No hay hábitos repetitivos',emptyScheduled:'No hay hábitos programados',title:'Nombre',schedule:'Tipo de hábito',interval:'Repetitivo',scheduled:'Programado',intervalLabel:'Cada (minutos)',every:'Cada',minutesShort:'min',at:'A las',time:'Hora',enabled:'Activar recordatorio',category:'Animación',message:'Mensaje',restore:'Restaurar mensaje predeterminado',template:'Plantilla',other:'Otro hábito',personality:'Personalidad',name:'Tu nombre',namePrompt:'¿Cómo te llamas?',save:'Guardar',cancel:'Cancelar',delete:'Eliminar',edit:'Editar',actions:'Acciones del hábito',top:'Siempre en primer plano',showPet:'Mostrar mascota',dnd:'No molestar',testNotification:'Probar notificación',language:'Idioma',es:'Español',en:'Inglés',tasksTab:'Mis hábitos',settingsTab:'Opciones',repeating:'Repetitivos',planned:'Programados'},
  en:{tasks:'My habits',options:'Settings',add:'Add habit',empty:'No habits yet',emptyRepeating:'No repeating habits',emptyScheduled:'No scheduled habits',title:'Name',schedule:'Habit type',interval:'Repeating',scheduled:'Scheduled',intervalLabel:'Every (minutes)',every:'Every',minutesShort:'min',at:'At',time:'Time',enabled:'Enable reminder',category:'Animation',message:'Message',restore:'Restore default message',template:'Template',other:'Other habit',personality:'Personality',name:'Your name',namePrompt:'What is your name?',save:'Save',cancel:'Cancel',delete:'Delete',edit:'Edit',actions:'Habit actions',top:'Always on top',showPet:'Show pet',dnd:'Do not disturb',testNotification:'Test notification',language:'Language',es:'Spanish',en:'English',tasksTab:'My habits',settingsTab:'Settings',repeating:'Repeating',planned:'Scheduled'},
};
const audioWords={es:{soundEnabled:'Sonido de notificaciones',volume:'Volumen',sound:'Sonido',testSound:'Probar sonido',sounds:{soft:'Suave',bell:'Campanilla',pixel:'Pixel',pop:'Pop',magic:'Mágico'}},en:{soundEnabled:'Notification sound',volume:'Volume',sound:'Sound',testSound:'Test sound',sounds:{soft:'Soft',bell:'Bell',pixel:'Pixel',pop:'Pop',magic:'Magic'}}};
function PixelPanel({children,className=''}:{children:ReactNode;className?:string}){return <section className={`pixel-panel ${className}`}>{children}</section>}
function PixelButton({variant='normal',className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'normal'|'danger'}){return <button className={`pixel-button ${variant==='danger'?'danger':''} ${className}`} {...props}/>}
function SegmentedTabs({active,onChange,t}:{active:'tasks'|'settings';onChange:(tab:'tasks'|'settings')=>void;t:typeof words.es}){return <nav className="segmented-tabs" role="tablist" aria-label={t.options}><button role="tab" className={`segmented-tab ${active==='tasks'?'active':''}`} aria-selected={active==='tasks'} onClick={()=>onChange('tasks')}>{t.tasksTab}</button><button role="tab" className={`segmented-tab ${active==='settings'?'active':''}`} aria-selected={active==='settings'} onClick={()=>onChange('settings')}>{t.settingsTab}</button></nav>}
function PixelIcon({name,alt=''}:{name:keyof typeof iconFiles;alt?:string}){return <img className="pixel-icon" src={iconFiles[name]} alt={alt} draggable={false}/>}
function PixelToggle({checked,onChange,label,disabled=false}:{checked:boolean;onChange:(value:boolean)=>void;label:string;disabled?:boolean}){return <input className="pixel-toggle" type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={e=>onChange(e.target.checked)}/>}
function SettingRow({icon,children,control}:{icon:keyof typeof iconFiles;children:ReactNode;control:ReactNode}){return <div className="setting-row"><PixelIcon name={icon}/><span>{children}</span><div className="setting-control">{control}</div></div>}
function SectionHeader({title,count}:{title:string;count:number}){return <h2 className="section-heading"><span>{title}</span><span className="section-count">{count}</span></h2>}

function habitIcon(habit:Habit):keyof typeof iconFiles{const name=habit.name.toLowerCase();if(habit.icon==='water'||habit.category==='drink_water'||/agua|water|beber/.test(name))return 'water';if(habit.icon==='stretch'||habit.category==='stretch'||/estir|stretch|postur|posture/.test(name))return 'stretch';if(habit.icon==='meal'||/comida|meal|almuerzo|cena/.test(name))return 'meal';return habit.icon in iconFiles?habit.icon as keyof typeof iconFiles:'reminder'}
function HabitRow({habit,onEdit,onDelete,t,menuOpen,onMenuToggle,onMenuClose}:{habit:Habit;onEdit:()=>void;onDelete:()=>void;t:typeof words.es;menuOpen:boolean;onMenuToggle:()=>void;onMenuClose:()=>void}){
  const trigger=useRef<HTMLButtonElement>(null),menuRef=useRef<HTMLDivElement>(null),[position,setPosition]=useState<{left:number;top:number}|null>(null);
  useLayoutEffect(()=>{if(!menuOpen||!trigger.current||!menuRef.current)return;const anchor=trigger.current.getBoundingClientRect(),menu=menuRef.current,{width,height}=menu.getBoundingClientRect(),gap=8;setPosition({left:Math.max(gap,Math.min(anchor.right-width,window.innerWidth-width-gap)),top:anchor.bottom+height<=window.innerHeight-gap?anchor.bottom:Math.max(gap,anchor.top-height)})},[menuOpen]);
  useEffect(()=>{if(!menuOpen)return;const outside=(e:globalThis.PointerEvent)=>{const target=e.target as Node;if(!trigger.current?.contains(target)&&!menuRef.current?.contains(target))onMenuClose()},escape=(e:KeyboardEvent)=>{if(e.key==='Escape')onMenuClose()},repositionGuard=()=>onMenuClose();document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);document.addEventListener('scroll',repositionGuard,true);window.addEventListener('resize',repositionGuard);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);document.removeEventListener('scroll',repositionGuard,true);window.removeEventListener('resize',repositionGuard)}},[menuOpen,onMenuClose]);
  return <PixelPanel className={`habit-row ${habit.enabled?'':'disabled-task'}`}><span className={`category-indicator ${habit.type}`} aria-hidden="true"/><PixelIcon name={habitIcon(habit)}/><div className="habit-details"><strong>{habit.name}</strong><small><PixelIcon name="clock"/>{habit.type==='interval'?`${t.every} ${habit.intervalMinutes} ${t.minutesShort}`:`${t.at} ${habit.scheduledTime}`}</small></div><div className="habit-actions"><button ref={trigger} className="habit-menu-button" aria-label={t.actions} aria-expanded={menuOpen} onClick={onMenuToggle}>···</button>{menuOpen&&createPortal(<div ref={menuRef} className="habit-menu" role="menu" style={{left:position?.left??0,top:position?.top??0,visibility:position?'visible':'hidden'}}><button role="menuitem" onClick={()=>{onMenuClose();onEdit()}}>{t.edit}</button><button role="menuitem" onClick={()=>{onMenuClose();onDelete()}}>{t.delete}</button></div>,document.body)}</div></PixelPanel>;
}
function HabitEditor({habit,language,personality,onSave,onCancel}:{habit:Habit;language:'es'|'en';personality:Personality;onSave:(habit:Habit)=>void;onCancel:()=>void}){
  const t=words[language],[name,setName]=useState(habit.name),[type,setType]=useState(habit.type),[interval,setIntervalValue]=useState(habit.type==='interval'?habit.intervalMinutes:15),[time,setTime]=useState(habit.type==='scheduled'?habit.scheduledTime:'09:00'),[enabled,setEnabled]=useState(habit.enabled),[icon,setIcon]=useState(habit.icon),[reminderType,setReminderType]=useState<ReminderType>(habit.reminderType||'encourage'),[messageMode,setMessageMode]=useState<'default'|'custom'>(habit.messageMode||'default'),[customMessage,setCustomMessage]=useState(habit.customMessage||''),[template,setTemplate]=useState('');
  const message=messageMode==='custom'?customMessage:getDefaultMessage(personality,reminderType,language);
  const chooseTemplate=(id:string)=>{setTemplate(id);const value=habitTemplates[id];if(!value)return;setName(value.name[language]);setReminderType(value.type);setMessageMode('default');setCustomMessage('');setType(value.schedule);if(value.schedule==='interval')setIntervalValue(value.minutes||60);else setTime(value.time||'09:00')};
  const base={id:habit.id,name:name.trim(),icon,enabled,reminderType,messageMode,...(messageMode==='custom'?{customMessage}:{})};
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onCancel()}}><PixelPanel className="task-editor"><form onSubmit={e=>{e.preventDefault();if(type==='interval')onSave({...base,type,intervalMinutes:Math.max(1,interval),nextTriggerAt:Date.now()+Math.max(1,interval)*60000});else onSave({...base,type,scheduledTime:time,nextTriggerAt:nextScheduledAt(time,Date.now())})}}>
    <div className="editor-heading"><PixelIcon name={habitIcon({...habit,name,icon} as Habit)}/><h2>{habit.id===0?t.add:t.edit}</h2></div>
    {habit.id===0&&<label className="field"><span>{t.template}</span><select value={template} onChange={e=>chooseTemplate(e.target.value)}><option value="">{t.other}</option>{Object.entries(habitTemplates).map(([id,item])=><option key={id} value={id}>{item.name[language]}</option>)}</select></label>}
    <label className="field"><span>{t.title}</span><input autoFocus required maxLength={60} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="field"><span>{t.category}</span><select value={reminderType} onChange={e=>setReminderType(e.target.value as ReminderType)}>{reminderTypes.map(id=><option key={id} value={id}>{reminderLabels[language][id]}</option>)}</select></label>
    <label className="field"><span>{t.message}</span><textarea rows={2} maxLength={120} value={message} onChange={e=>{setCustomMessage(e.target.value);setMessageMode('custom')}}/></label>
    <PixelButton type="button" className="restore-message" onClick={()=>{setMessageMode('default');setCustomMessage('')}}>{t.restore}</PixelButton>
    <label className="field"><span>{t.schedule}</span><select value={type} onChange={e=>setType(e.target.value as Habit['type'])}><option value="interval">{t.interval}</option><option value="scheduled">{t.scheduled}</option></select></label>
    {type==='interval'?<label className="field"><span>{t.intervalLabel}</span><input type="number" required min={1} max={1440} value={interval} onChange={e=>setIntervalValue(Number(e.target.value))}/></label>:<label className="field"><span>{t.time}</span><input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>}
    <label className="editor-toggle"><span>{t.enabled}</span><PixelToggle checked={enabled} onChange={setEnabled} label={t.enabled}/></label>
    <footer className="editor-actions"><span/><PixelButton type="button" onClick={onCancel}>{t.cancel}</PixelButton><PixelButton type="submit" className="primary-action">{t.save}</PixelButton></footer>
  </form></PixelPanel></div>;
}

function Main() {
  const [habits,setHabits]=useState(()=>loadHabits(localStorage)),[tab,setTab]=useState<'tasks'|'settings'>('tasks'),[openMenu,setOpenMenu]=useState<number|null>(null);
  const [userName,setUserName]=useState(()=>loadUserName(localStorage)),[firstRun,setFirstRun]=useState(()=>!loadUserName(localStorage)),[firstRunDraft,setFirstRunDraft]=useState('');
  const [top,setTop]=useState(localStorage.getItem('kitsune-always-on-top')==='true'),[notificationSettings,setNotificationSettings]=useState(()=>loadNotificationSettings(localStorage));
  const [language,setLanguage]=useState<'es'|'en'>(localStorage.getItem('kitsune-language')==='en'?'en':'es');
  const [personality,setPersonality]=useState<Personality>(()=>{const value=localStorage.getItem('kitsune-personality');return (personalities as readonly string[]).includes(value||'')?value as Personality:'calm'});
  const [draft,setDraft]=useState<Habit|null>(null),t=words[language];
  const audioText=audioWords[language];
  const updateNotificationSettings=(patch:Partial<NotificationSettings>)=>{const next={...loadNotificationSettings(localStorage),...patch};saveNotificationSettings(localStorage,next);setNotificationSettings(next);if(patch.dnd!==undefined)void emitTo('pet','dnd-changed',next.dnd)};
  const testSound=()=>{const settings=loadNotificationSettings(localStorage);void notificationAudio.play(settings.sound,settings.volume).catch(error=>{if(import.meta.env.DEV)console.warn('[NotificationAudio] test playback failed',error)})};
  const testNotification=()=>void emitTo('pet','test-notification',null);
  useEffect(()=>{void getCurrentWindow().setTheme('dark')},[]);
  useEffect(()=>{if(firstRun)void getCurrentWindow().show().then(()=>getCurrentWindow().setFocus())},[firstRun]);
  useEffect(()=>{setOpenMenu(null)},[tab]);
  useEffect(()=>{localStorage.setItem('kitsune-always-on-top',String(top));void getAllWindows().then(windows=>windows.find(w=>w.label==='pet')?.setAlwaysOnTop(top))},[top]);
  useEffect(()=>{localStorage.setItem('kitsune-language',language)},[language]);
  useEffect(()=>{localStorage.setItem('kitsune-personality',personality)},[personality]);
  useEffect(()=>{const un=listen('tray-dnd-toggle',()=>updateNotificationSettings({dnd:!loadNotificationSettings(localStorage).dnd}));return()=>{void un.then(f=>f())}},[notificationSettings.dnd]);
  useEffect(()=>{localStorage.setItem('kitsune-management-tab',tab)},[tab]);
  useEffect(()=>{const win=getCurrentWindow(),size=firstRun?{width:420,height:230}:managementWindowSize();void (async()=>{if(await win.isMaximized())await win.unmaximize();await win.setResizable(false);await win.setMaximizable(false);await win.setSize(new LogicalSize(size.width,size.height))})()},[firstRun]);
  const showPet=async()=>{const pet=(await getAllWindows()).find(w=>w.label==='pet');await pet?.show();await pet?.setFocus()};
  const finishFirstRun=()=>{const name=saveUserName(localStorage,firstRunDraft);if(!name)return;setUserName(name);setFirstRun(false);void emitTo('pet','user-name-saved',name);void getCurrentWindow().hide()};
  const commit=(next:Habit[])=>{setHabits(next);localStorage.setItem('kitsune-tasks',JSON.stringify(next));void emitTo('pet','habits-changed',next)};
  const saveHabit=(habit:Habit)=>{const current=loadHabits(localStorage),old=current.find(x=>x.id===habit.id);if(old&&old.type===habit.type&&old.enabled===habit.enabled&&((old.type==='interval'&&habit.type==='interval'&&old.intervalMinutes===habit.intervalMinutes)||(old.type==='scheduled'&&habit.type==='scheduled'&&old.scheduledTime===habit.scheduledTime)))habit={...habit,nextTriggerAt:old.nextTriggerAt,...(old.type==='scheduled'&&habit.type==='scheduled'&&old.triggeredAt!==undefined?{triggeredAt:old.triggeredAt}:{})} as Habit;const next=old?current.map(x=>x.id===habit.id?habit:x):[...current,{...habit,id:Date.now()}];commit(next);setDraft(null)};
  const deleteHabit=(id:number)=>{commit(loadHabits(localStorage).filter(x=>x.id!==id));localStorage.removeItem(`kitsune-next-${id}`);localStorage.removeItem(`kitsune-fired-${id}`);setDraft(null)};
  return <main className="app-window">
    <header className="main-header"><div><span className="eyebrow">KITSUNE PET &gt;</span><h1>{tab==='tasks'?t.tasks:t.options}</h1></div></header>
    <SegmentedTabs active={tab} onChange={setTab} t={t}/>
    <section className="main-content" key={tab}>
      {tab==='tasks'?<>
        <div className="task-list" onScroll={()=>setOpenMenu(null)}>
          {(['interval','scheduled'] as const).map(type=>{const group=habits.filter(h=>h.type===type);return <section className="habit-group" key={type}><SectionHeader title={type==='interval'?t.repeating:t.planned} count={group.length}/>{group.length?group.map(habit=><HabitRow key={habit.id} habit={habit} t={t} menuOpen={openMenu===habit.id} onMenuToggle={()=>setOpenMenu(openMenu===habit.id?null:habit.id)} onMenuClose={()=>setOpenMenu(null)} onEdit={()=>setDraft({...habit})} onDelete={()=>deleteHabit(habit.id)}/>):<p className="empty-group">{type==='interval'?t.emptyRepeating:t.emptyScheduled}</p>}</section>})}
          <PixelButton className="add-habit" onClick={()=>setDraft({id:0,name:'',type:'interval',intervalMinutes:15,nextTriggerAt:Date.now()+900000,enabled:true,icon:'reminder',reminderType:'encourage',messageMode:'default'})}>＋ {t.add}</PixelButton>
        </div>
      </>:<PixelPanel className="settings-panel">
        <SettingRow icon="settings" control={<input className="pixel-select" aria-label={t.name} value={userName} onChange={e=>{setUserName(e.target.value);saveUserName(localStorage,e.target.value)}}/>}>{t.name}</SettingRow>
        <SettingRow icon="settings" control={<PixelToggle checked={top} onChange={setTop} label={t.top}/>}>{t.top}</SettingRow>
        <SettingRow icon="reminder" control={<PixelButton onClick={()=>void showPet()}>{t.showPet}</PixelButton>}>{t.showPet}</SettingRow>
        <SettingRow icon="clock" control={<PixelToggle checked={notificationSettings.dnd} onChange={dnd=>updateNotificationSettings({dnd})} label={t.dnd}/>}>{t.dnd}</SettingRow>
        <SettingRow icon="reminder" control={<PixelToggle checked={notificationSettings.soundEnabled} onChange={soundEnabled=>updateNotificationSettings({soundEnabled})} label={audioText.soundEnabled}/>}>{audioText.soundEnabled}</SettingRow>
        <SettingRow icon="clock" control={<div className="volume-control"><input className="pixel-range" type="range" min="0" max="100" step="1" value={notificationSettings.volume} style={{background:`linear-gradient(to right,#45dce0 ${notificationSettings.volume}%,#151827 ${notificationSettings.volume}%)`}} aria-label={audioText.volume} onChange={e=>updateNotificationSettings({volume:Number(e.target.value)})}/><output>{notificationSettings.volume}%</output></div>}>{audioText.volume}</SettingRow>
        <SettingRow icon="reminder" control={<select className="pixel-select" aria-label={audioText.sound} value={notificationSettings.sound} onChange={e=>updateNotificationSettings({sound:e.target.value as NotificationSettings['sound']})}>{notificationSounds.map(sound=><option key={sound} value={sound}>{audioText.sounds[sound]}</option>)}</select>}>{audioText.sound}</SettingRow>
        <SettingRow icon="reminder" control={<PixelButton onClick={testSound}>{audioText.testSound}</PixelButton>}>{audioText.testSound}</SettingRow>
        <SettingRow icon="reminder" control={<PixelButton onClick={testNotification}>{t.testNotification}</PixelButton>}>{t.testNotification}</SettingRow>
        <SettingRow icon="settings" control={<select className="pixel-select" aria-label={t.personality} value={personality} onChange={e=>setPersonality(e.target.value as Personality)}>{personalities.map(id=><option key={id} value={id}>{personalitiesLabels[language][id]}</option>)}</select>}>{t.personality}</SettingRow>
        <SettingRow icon="settings" control={<select className="pixel-select" aria-label={t.language} value={language} onChange={e=>setLanguage(e.target.value as 'es'|'en')}><option value="es">{t.es}</option><option value="en">{t.en}</option></select>}>{t.language}</SettingRow>
      </PixelPanel>}
    </section>
    {draft&&<HabitEditor key={draft.id||'new'} habit={draft} language={language} personality={personality} onSave={saveHabit} onCancel={()=>setDraft(null)}/>}
    {firstRun&&<div className="modal-backdrop"><PixelPanel className="task-editor name-dialog"><form onSubmit={e=>{e.preventDefault();finishFirstRun()}}><div className="editor-heading"><PixelIcon name="settings"/><h2>{t.namePrompt}</h2></div><label className="field name-field"><span>{t.name}</span><input autoFocus maxLength={40} value={firstRunDraft} onChange={e=>setFirstRunDraft(e.target.value)} required/></label><div className="editor-actions"><span/><PixelButton type="submit" disabled={!firstRunDraft.trim()}>{t.save}</PixelButton></div></form></PixelPanel></div>}
  </main>;
}

const label=getCurrentWindow().label;
document.documentElement.classList.toggle('pet-window',label==='pet');document.body.classList.toggle('pet-window',label==='pet');
createRoot(document.getElementById('root')!).render(label==='pet'?<Pet/>:<Main/>);
