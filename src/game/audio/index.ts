import type { SceneFrame, GameEvent, Preferences } from '../contracts'

function voiceBank(ctx:AudioContext) {
  const master=ctx.createGain(), motor=ctx.createOscillator(), exhaust=ctx.createBiquadFilter(), throttle=ctx.createGain(), road=ctx.createGain(), rubber=ctx.createBiquadFilter(), noise=ctx.createBufferSource()
  master.gain.value=0; master.connect(ctx.destination)
  motor.type='sawtooth'; motor.frequency.value=38; exhaust.type='lowpass'; exhaust.frequency.value=160; throttle.gain.value=0
  motor.connect(exhaust).connect(throttle).connect(master)
  const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate), samples=buffer.getChannelData(0)
  let seed=21
  for(let i=0;i<samples.length;i++){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; samples[i]=seed/2147483648-1 }
  noise.buffer=buffer; noise.loop=true; rubber.type='bandpass'; rubber.Q.value=.8; road.gain.value=0
  noise.connect(rubber).connect(road).connect(master); motor.start(); noise.start()
  const voices=new Set<OscillatorNode>(), alarmVoices=new Set<OscillatorNode>(), last=new Map<string,number>()
  let nextAlarm=0
  function tone(start:number,end:number,duration:number,type:OscillatorType,volume:number,delay=0,isAlarm=false) {
    if(voices.size>=16)return
    const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+delay
    osc.type=type; osc.frequency.setValueAtTime(start,t); osc.frequency.exponentialRampToValueAtTime(end,t+duration)
    gain.gain.setValueAtTime(.0001,t); gain.gain.linearRampToValueAtTime(volume,t+.008); gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    voices.add(osc); if(isAlarm)alarmVoices.add(osc)
    osc.onended=()=>{voices.delete(osc); alarmVoices.delete(osc); osc.disconnect(); gain.disconnect()}; osc.connect(gain).connect(master); osc.start(t); osc.stop(t+duration+.01)
  }
  function update(frame:SceneFrame,events:readonly GameEvent[],preferences:Preferences) {
    const t=ctx.currentTime, drive=frame.phase==='driving'||frame.phase==='autoTravel', v=frame.truck.velocity, yaw=frame.truck.pose.yaw
    const speed=Math.hypot(v.x,v.z), slip=Math.abs(v.x*Math.cos(yaw)-v.z*Math.sin(yaw)), load=Math.min(1,Math.max(0,frame.engineLoad))
    master.gain.setTargetAtTime(preferences.muted?0:.48,t,.018)
    motor.frequency.setTargetAtTime(31+Math.min(speed,43)*1.5+load*21,t,.09); throttle.gain.setTargetAtTime(drive?.095+load*.05:0,t,.045)
    exhaust.frequency.setTargetAtTime(140+260*load,t,.1); rubber.frequency.setTargetAtTime(390+Math.min(11,slip)*115,t,.09)
    road.gain.setTargetAtTime(drive?Math.min(.2,speed*.0018+slip*.015):0,t,.05)
    const low=frame.phase==='driving' && frame.fuelFraction>0 && frame.fuelFraction<.15
    if(!low || preferences.muted) { for(const voice of alarmVoices){voice.stop(); alarmVoices.delete(voice)}; nextAlarm=0 }
    if(preferences.muted || ctx.state!=='running')return
    const alarm=()=>{tone(650,635,.11,'square',.065,0,true); tone(650,635,.11,'square',.06,.2,true); nextAlarm=t+3.5}
    for(const e of events) {
      if(e.kind==='perkFx'&&(e.perkId==='trail-ground'||e.perkId==='remains-pop'))continue
      if((last.get(e.kind)??-1)>t-.085) continue
      last.set(e.kind,t)
      switch(e.kind){
        case 'impact': tone(157,27,.22,'sawtooth',.31); tone(480,63,.075,'triangle',.14); break
        case 'kill': tone(95,29,.13,'triangle',.22); break
        case 'pickup': tone(490,740,.11,'sine',.17); tone(835,995,.15,'sine',.14,.085); break
        case 'perkFx': tone(310,92,.13,'triangle',.09); break
        case 'stationArrival': tone(350,350,.19,'triangle',.18); tone(520,520,.3,'triangle',.16,.19); break
        case 'lowFuel': if(low && t>=nextAlarm)alarm(); break
        case 'defeat': tone(209,98,.64,'sawtooth',.1); break
        case 'victory': for(const [i,n] of [392,494,587,784].entries())tone(n,n,.32,'triangle',.17,i*.13); break
      }
    }
    if(low && t>=nextAlarm)alarm()
  }
  return {update,stop(){motor.stop(); noise.stop(); for(const v of voices)v.stop(); master.disconnect()}}
}

export function createAudio() {
  let ctx:AudioContext|undefined, bank:ReturnType<typeof voiceBank>|undefined, disposed=false
  async function unlock() {
    if(disposed)return
    try {
      if(!ctx){ctx=new AudioContext(); bank=voiceBank(ctx)}
      if(ctx.state!=='running')await ctx.resume()
    } catch { if(!bank && ctx){void ctx.close().catch(()=>{}); ctx=undefined} }
  }
  function update(frame:SceneFrame,events:readonly GameEvent[],preferences:Preferences){if(!disposed)bank?.update(frame,events,preferences)}
  function dispose(){if(disposed)return; disposed=true; bank?.stop(); if(ctx)void ctx.close().catch(()=>{}); bank=undefined; ctx=undefined}
  return {unlock,update,dispose}
}
