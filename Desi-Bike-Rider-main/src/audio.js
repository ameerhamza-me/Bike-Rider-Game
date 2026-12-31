import {getBike,bikePerformance} from "./shared/bikes.js";
import { BUILTIN_VOICES, NEW_VOICES, LEGACY_VOICES } from "./voiceLibrary.js";

// Built-in original voices are ready by default. Optional user recordings are local only.
export class AudioCycle {
  constructor(){
    this.clips=NEW_VOICES.map(c=>({...c}));
    this.index=0;this.mode="effects";this.current=null;this.context=null;this.queue=0;
    this.motor=null;this.cache=new Map();this.custom=false;this.pack="new";
  }
  names(){return this.clips.map(c=>c.name);}
  setFiles(files){
    const selected=Array.from(files).filter(f=>f.type.startsWith("audio/")||/\.(mp3|wav|ogg|m4a|aac)$/i.test(f.name)).slice(0,200);
    if(!selected.length)return this.names();
    this.disposeClips();this.custom=true;this.pack="custom";
    this.clips=selected.map(f=>({name:f.name,url:URL.createObjectURL(f),custom:true}));
    this.preload();return this.names();
  }
  restoreBuiltins(pack="new"){
    this.disposeClips();this.custom=false;this.pack=pack;
    this.clips=(pack==="all"?BUILTIN_VOICES:pack==="legacy"?LEGACY_VOICES:NEW_VOICES).map(c=>({...c}));this.preload();return this.names();
  }
  disposeClips(){
    this.resetCycle();
    this.clips.filter(c=>c.custom).forEach(c=>URL.revokeObjectURL(c.url));
    this.clips=[];this.cache.clear();
  }
  resetCycle(){if(this.current){this.current.pause();this.current=null;}this.queue=0;this.index=0;}
  setMode(mode){
    this.mode=mode;
    if(mode!=="voices")this.resetCycle();
    if(mode==="mute")this.updateEngine(0,false);
  }
  async unlock(){
    try{
      this.context ||= new (window.AudioContext||window.webkitAudioContext)();
      if(this.context.state!=="running")await this.context.resume();
      this.preload();
    }catch{}
  }
  // Decode only the next few clips; avoid preloading large voice packs into mobile memory.
  load(clip){
    if(!this.context)return Promise.reject(new Error("No Web Audio"));
    if(!this.cache.has(clip.url)){
      const promise=fetch(clip.url).then(r=>{if(!r.ok)throw new Error("Missing clip");return r.arrayBuffer();}).then(buffer=>this.context.decodeAudioData(buffer));
      this.cache.set(clip.url,promise);
      promise.catch(()=>this.cache.delete(clip.url));
    }
    return this.cache.get(clip.url);
  }
  preload(){
    if(!this.context||!this.clips.length||this.mode!=="voices")return;
    const urls=new Set();
    for(let n=0;n<Math.min(3,this.clips.length);n++){const clip=this.clips[(this.index+n)%this.clips.length];urls.add(clip.url);this.load(clip).catch(()=>{});}
    // Keep a bounded cache for long custom playlists.
    if(this.clips.length>14)for(const url of this.cache.keys())if(this.cache.size>8&&!urls.has(url))this.cache.delete(url);
  }
  updateEngine(speed,active,{throttle=false,boost=false,drift=false,bikeId="classic70",equalBikes=false}={}){
    if(!this.context||this.context.state!=="running")return;
    const ctx=this.context;
    if(!this.motor&&active&&this.mode!=="mute"){
      const oscillator=ctx.createOscillator(),harmonic=ctx.createOscillator(),harmGain=ctx.createGain(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      oscillator.type="triangle";harmonic.type="sawtooth";harmGain.gain.value=.19;filter.type="lowpass";filter.frequency.value=260;gain.gain.value=0;
      oscillator.connect(filter);harmonic.connect(harmGain).connect(filter);filter.connect(gain).connect(ctx.destination);oscillator.start();harmonic.start();this.motor={oscillator,harmonic,harmGain,filter,gain};
    }
    if(this.motor){
      const bike=getBike(bikeId),perf=bikePerformance(bikeId,equalBikes),s=Math.min(1,Math.abs(speed)/(perf.boost/3.6)),m=this.motor,now=ctx.currentTime;
      const gear=Math.min(4,Math.floor(s*5)),rpm=(s*5-gear),pitch=(38+gear*7+rpm*33+(throttle?12:0)+(boost?8:0))*bike.engine;
      m.oscillator.frequency.setTargetAtTime(pitch,now,.06);m.harmonic.frequency.setTargetAtTime(pitch*(bike.engine>1.25?2.98:2.01),now,.06);
      m.filter.frequency.setTargetAtTime((175+s*580+(throttle?180:0))*Math.sqrt(bike.engine),now,.07);
      m.harmGain.gain.setTargetAtTime(bike.engine>1.25?.29:bike.engine<.9?.12:.19,now,.1);
      m.gain.gain.setTargetAtTime(active&&this.mode!=="mute"?(this.current? .009:.022)+(throttle?.022:.005)+s*.022:0,now,.09);
    }
  }
  effect(kind,major=false){
    if(this.mode==="mute"||!this.context||this.context.state!=="running")return;
    const ctx=this.context,now=ctx.currentTime;
    if(kind==="crash"){
      const duration=major?.62:.20,buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++){const t=i/ctx.sampleRate;data[i]=(Math.random()*2-1)*Math.exp(-t*(major?7:19));}
      const noise=ctx.createBufferSource(),lp=ctx.createBiquadFilter(),ng=ctx.createGain();noise.buffer=buffer;lp.type="lowpass";lp.frequency.setValueAtTime(major?1700:800,now);lp.frequency.exponentialRampToValueAtTime(140,now+duration);ng.gain.value=major?.34:.18;noise.connect(lp).connect(ng).connect(ctx.destination);noise.start();
    }
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain();filter.type="lowpass";filter.frequency.value=kind==="crash"?650:1900;
    const osc=ctx.createOscillator();osc.type=kind==="crash"?"triangle":"sine";
    osc.frequency.setValueAtTime(kind==="crash"?120:kind==="warning"?880:kind==="near"?810:kind==="coin"?1200:kind==="delivery"?740:620,now);
    osc.frequency.exponentialRampToValueAtTime(kind==="crash"?38:kind==="warning"?510:kind==="delivery"?1480:kind==="near"?1560:920,now+.13);
    gain.gain.setValueAtTime(.001,now);gain.gain.exponentialRampToValueAtTime(.12,now+.018);gain.gain.exponentialRampToValueAtTime(.001,now+.22);
    osc.connect(filter).connect(gain).connect(ctx.destination);osc.start(now);osc.stop(now+.24);
  }
  async preview(){
    await this.unlock();if(this.mode!=="voices"||!this.clips.length)return;this.queue++;this.playNext();
  }
  collision(major=false,{immediate=false}={}){
    if(this.mode==="mute")return;
    this.effect("crash",major);
    if(this.mode!=="voices"||!this.clips.length)return;
    // Actual impacts interrupt stale speech; previews retain the serial queue.
    if(immediate){
      if(this.current&&!major)return null;
      this.current?.pause();this.current=null;this.queue=0;
    }
    const name=this.clips[this.index]?.name;
    this.queue++;
    this.playNext();return name;
  }
  playNext(){
    if(this.current||!this.queue||this.mode!=="voices"||!this.clips.length)return;
    this.queue--;
    const clip=this.clips[this.index];this.index=(this.index+1)%this.clips.length;
    let cancelled=false,source=null,html=null,timer=null;
    const task={clip,pause(){cancelled=true;clearTimeout(timer);try{source?.stop()}catch{}html?.pause();}};
    this.current=task;
    const finish=()=>{clearTimeout(timer);if(cancelled||this.current!==task)return;this.current=null;this.playNext();};
    task.onended=finish;
    const fallback=()=>{
      if(cancelled||this.current!==task)return;
      try{
        html=new Audio(clip.url);html.volume=.95;html.onended=finish;html.onerror=finish;
        timer=setTimeout(()=>{html.pause();finish();},7000);
        const play=html.play();if(play?.catch)play.catch(finish);
      }catch{finish();}
    };
    if(this.context&&this.context.state==="running"){
      this.load(clip).then(buffer=>{
        if(cancelled||this.current!==task)return;
        const ctx=this.context,gain=ctx.createGain();gain.gain.value=.92;
        source=ctx.createBufferSource();source.buffer=buffer;source.connect(gain).connect(ctx.destination);source.onended=finish;
        source.start(0,0,Math.min(buffer.duration,7));
      }).catch(fallback);
      this.preload();
    }else fallback();
  }
}
