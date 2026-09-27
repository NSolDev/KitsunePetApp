export const notificationSounds=['soft','bell','pixel','pop','magic'] as const;
export type NotificationSound=typeof notificationSounds[number];
export type NotificationSettings={dnd:boolean;soundEnabled:boolean;volume:number;sound:NotificationSound};
type Store=Pick<Storage,'getItem'|'setItem'>;
const defaults:NotificationSettings={dnd:false,soundEnabled:true,volume:70,sound:'soft'};
const keys={dnd:'kitsune-dnd',soundEnabled:'kitsune-notification-sound-enabled',volume:'kitsune-notification-volume',sound:'kitsune-notification-sound'} as const;

export function loadNotificationSettings(store:Store):NotificationSettings {
  const rawVolume=Number(store.getItem(keys.volume)),rawSound=store.getItem(keys.sound);
  const settings:NotificationSettings={
    dnd:store.getItem(keys.dnd)==='true',
    soundEnabled:store.getItem(keys.soundEnabled)!=='false',
    volume:store.getItem(keys.volume)===null?defaults.volume:Math.max(0,Math.min(100,Number.isFinite(rawVolume)?Math.round(rawVolume):defaults.volume)),
    sound:notificationSounds.includes(rawSound as NotificationSound)?rawSound as NotificationSound:defaults.sound,
  };
  saveNotificationSettings(store,settings);
  return settings;
}

export function saveNotificationSettings(store:Store,settings:NotificationSettings) {
  store.setItem(keys.dnd,String(settings.dnd));
  store.setItem(keys.soundEnabled,String(settings.soundEnabled));
  store.setItem(keys.volume,String(Math.max(0,Math.min(100,Math.round(settings.volume)))));
  store.setItem(keys.sound,notificationSounds.includes(settings.sound)?settings.sound:defaults.sound);
}

export function notificationPresentation(dnd:boolean,soundEnabled:boolean,preview=false) {
  const visual=preview||!dnd;
  return {visual,audio:visual&&soundEnabled};
}
