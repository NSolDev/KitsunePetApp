import type { ReminderType, Locale } from './reminder-catalog.ts';

type Template={type:ReminderType;name:Record<Locale,string>;schedule:'interval'|'scheduled';minutes?:number;time?:string};
export const habitTemplates:Record<string,Template>={
  drink_water:{type:'drink_water',name:{es:'Beber agua',en:'Drink water'},schedule:'interval',minutes:60},
  stretch:{type:'stretch',name:{es:'Estiramientos',en:'Stretch'},schedule:'interval',minutes:45},
  eat:{type:'eat',name:{es:'Comer',en:'Eat'},schedule:'scheduled',time:'14:00'},
  computer:{type:'computer',name:{es:'Usar ordenador',en:'Use computer'},schedule:'interval',minutes:120},
  think:{type:'think',name:{es:'Pensar / planificar',en:'Think / plan'},schedule:'scheduled',time:'09:00'},
  exercise:{type:'exercise',name:{es:'Ejercicio',en:'Exercise'},schedule:'scheduled',time:'18:00'},
  gaming_break:{type:'gaming_break',name:{es:'Descansar de jugar',en:'Gaming break'},schedule:'interval',minutes:90},
  posture:{type:'posture',name:{es:'Postura',en:'Posture'},schedule:'interval',minutes:60},
  eye_rest:{type:'eye_rest',name:{es:'Descanso visual',en:'Eye rest'},schedule:'interval',minutes:30},
  personal_care:{type:'personal_care',name:{es:'Cuidado personal',en:'Personal care'},schedule:'scheduled',time:'08:00'},
  supplement:{type:'supplement',name:{es:'Suplementos / medicación',en:'Supplements / medication'},schedule:'scheduled',time:'09:00'},
  cleaning:{type:'cleaning',name:{es:'Limpieza / orden',en:'Cleaning / tidy up'},schedule:'scheduled',time:'18:00'},
  work_study:{type:'work_study',name:{es:'Trabajo / estudio',en:'Work / study'},schedule:'interval',minutes:50},
  break:{type:'break',name:{es:'Pausa',en:'Break'},schedule:'interval',minutes:60},
  hobby:{type:'hobby',name:{es:'Tiempo libre / hobby',en:'Free time / hobby'},schedule:'scheduled',time:'19:00'},
};
