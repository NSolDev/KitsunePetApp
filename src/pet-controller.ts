import { restState, type Habit } from './habits.ts';
import type { PetAnimation } from './pet-state';
import { PetAnimationRegistry, getDefaultMessage, type Personality } from './reminder-catalog.ts';
import { pickInteractionMessage, type InteractionCategory } from './interaction-messages.ts';

export function resolveEventAnimation(habit: Pick<Habit, 'reminderType'>): PetAnimation {
  return PetAnimationRegistry[habit.reminderType || 'encourage'];
}

export function habitMessage(habit: Pick<Habit, 'reminderType'|'messageMode'|'customMessage'>, language: string, personality:Personality='calm') {
  if(habit.messageMode==='custom')return habit.customMessage??'';
  return getDefaultMessage(personality,habit.reminderType||'encourage',language==='en'?'en':'es');
}

export type PetControllerState =
  | { type: 'rest'; animation: 'idle' | 'sleep' }
  | { type: 'greeting'; message:string }
  | { type: 'affection'; message:string; category:string }
  | { type: 'event'; habit: Habit; animation: PetAnimation; message: string; triggeredAt: number; sequence: number; preview:boolean }
  | { type: 'debug'; animation: PetAnimation };

type PendingReminder={habit:Habit;language:string;personality:Personality;preview:boolean}|{greeting:string};

export class PetStateController {
  private habits: Habit[];
  private active: Exclude<PetControllerState, { type: 'rest' }> | undefined;
  private pending: PendingReminder[] = [];
  private doNotDisturb = false;
  private dragging = false;
  private clickPending = false;
  private sequence = 0;

  constructor(habits: Habit[]) { this.habits = habits; }

  get state(): PetControllerState { return this.stateAt(); }

  stateAt(now = Date.now()): PetControllerState {
    return this.active ?? { type: 'rest', animation: restState(this.habits, now) === 'IDLE' ? 'idle' : 'sleep' };
  }

  updateHabits(habits: Habit[]) { this.habits = habits; }

  greet(message:string){this.pending.unshift({greeting:message});this.startNext('es',Date.now())}

  setDoNotDisturb(enabled: boolean) {
    this.doNotDisturb = enabled;
    if (enabled) {
      this.pending = this.pending.filter(item=>'preview'in item&&item.preview);
      if (this.active?.type === 'event'&&!this.active.preview) this.active = undefined;
    }
  }

  beginClick() { this.clickPending = true; }
  pet(language='es',personality:Personality='calm',category?:InteractionCategory) { this.clickPending = false; if (!this.active && !this.dragging) {const current=this.stateAt(),comment=pickInteractionMessage(personality,language==='en'?'en':'es',Math.random,current.type==='rest'&&current.animation==='sleep',category);this.active={type:'affection',message:comment.text,category:comment.category}} }
  cancelClick(language: string, now = Date.now()) { this.clickPending = false; this.startNext(language, now); }

  notify(habit: Habit, language: string, now = Date.now(), personality:Personality='calm',preview=false) {
    if (this.doNotDisturb&&!preview) return;
    this.pending.push({habit,language,personality,preview});
    this.startNext(language, now);
  }

  finishAffection(language: string, now = Date.now()) {
    if (this.active?.type !== 'affection') return;
    this.active = undefined;
    this.startNext(language, now);
  }

  finishGreeting(language='es',now=Date.now()){
    if(this.active?.type!=='greeting')return;
    this.active=undefined;this.startNext(language,now);
  }

  finishEvent(sequence: number, language: string, now = Date.now()) {
    if (this.active?.type !== 'event' || this.active.sequence !== sequence) return;
    this.active = undefined;
    this.startNext(language, now);
  }

  debug(animation: PetAnimation) { this.pending = []; this.active = { type: 'debug', animation }; }
  resetDebug(language = 'es', now = Date.now()) {
    if (this.active?.type === 'debug') this.active = undefined;
    this.startNext(language, now);
  }

  beginDrag() { this.dragging = true; }
  endDrag(language: string, now = Date.now()) { this.clickPending = false; this.dragging = false; this.startNext(language, now); }

  private startNext(language: string, now: number) {
    if (this.active || (this.doNotDisturb&&!(this.pending[0]&&'preview'in this.pending[0]&&this.pending[0].preview)) || this.dragging || this.clickPending) return;
    const reminder = this.pending.shift();
    if(reminder&&'greeting'in reminder)this.active={type:'greeting',message:reminder.greeting};
    else if (reminder) this.active = { type: 'event', habit:reminder.habit, animation: resolveEventAnimation(reminder.habit), message: habitMessage(reminder.habit, reminder.language, reminder.personality), triggeredAt: now, sequence: ++this.sequence, preview:reminder.preview };
  }
}
