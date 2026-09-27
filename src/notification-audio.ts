import type {NotificationSound} from './notification-settings';

const tones:Record<NotificationSound,{frequency:number;duration:number;wave:OscillatorType}[]>= {
  soft:[{frequency:587,duration:.16,wave:'sine'},{frequency:784,duration:.24,wave:'sine'}],
  bell:[{frequency:784,duration:.28,wave:'triangle'},{frequency:988,duration:.32,wave:'sine'}],
  pixel:[{frequency:523,duration:.09,wave:'square'},{frequency:659,duration:.09,wave:'square'},{frequency:784,duration:.15,wave:'square'}],
  pop:[{frequency:660,duration:.12,wave:'triangle'},{frequency:880,duration:.1,wave:'sine'}],
  magic:[{frequency:523,duration:.12,wave:'sine'},{frequency:659,duration:.12,wave:'sine'},{frequency:784,duration:.12,wave:'sine'},{frequency:988,duration:.24,wave:'sine'}],
};

class NotificationAudioService {
  private context:AudioContext|undefined;

  async play(sound:NotificationSound,volume:number) {
    const AudioContextClass=globalThis.AudioContext;
    if(!AudioContextClass)throw new Error('Web Audio is unavailable');
    this.context??=new AudioContextClass();
    await this.context.resume();
    const context=this.context,now=context.currentTime,master=context.createGain();
    master.gain.setValueAtTime(Math.max(0,Math.min(100,volume))/100*.14,now);master.connect(context.destination);
    let offset=0;
    for(const tone of tones[sound]){
      const oscillator=context.createOscillator(),envelope=context.createGain(),start=now+offset,end=start+tone.duration;
      oscillator.type=tone.wave;oscillator.frequency.setValueAtTime(tone.frequency,start);
      envelope.gain.setValueAtTime(.001,start);envelope.gain.exponentialRampToValueAtTime(.7,start+.012);envelope.gain.exponentialRampToValueAtTime(.001,end);
      oscillator.connect(envelope);envelope.connect(master);oscillator.start(start);oscillator.stop(end);
      oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect()};offset+=tone.duration+.035;
    }
    const last=tones[sound].reduce((sum,tone)=>sum+tone.duration+.035,0);
    window.setTimeout(()=>master.disconnect(),last*1000+100);
  }
}

export const notificationAudio=new NotificationAudioService();
