export const USER_NAME_KEY='kitsune-user-name';

export function loadUserName(storage:Pick<Storage,'getItem'>):string {
  return storage.getItem(USER_NAME_KEY)?.trim()||'';
}

export function saveUserName(storage:Pick<Storage,'setItem'|'removeItem'>,name:string):string {
  const value=name.trim();
  if(value)storage.setItem(USER_NAME_KEY,value);else storage.removeItem(USER_NAME_KEY);
  return value;
}

export function startupGreeting(name:string,language:string,now=new Date()):string {
  const hour=now.getHours(),period=hour>=5&&hour<12?'morning':hour>=12&&hour<20?'afternoon':'night';
  const greetings=language==='en'?{morning:'Good morning',afternoon:'Good afternoon',night:'Good evening'}:{morning:'Buenos días',afternoon:'Buenas tardes',night:'Buenas noches'};
  const time=`${String(hour).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  return language==='en'?`${greetings[period]}, ${name}\nIt’s ${time}`:`${greetings[period]}, ${name}\nSon las ${time}`;
}
