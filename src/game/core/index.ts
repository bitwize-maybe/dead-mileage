import {fleet,vehicleIds,vehicleQuotes} from '../../config/fleet'
import type {CommandResult,DriveInput,Game,GameCommand,GameEvent,Phase,ResultView,SavePort,SceneFrame,UiSnapshot,WorldObject} from '../contracts'
import {freshSave,load} from '../persistence'
import {canReroll,draw,shop,value} from '../progression'
import {drive,maxFuel,maxHull,recover,stop} from '../vehicle'
import {distance,finishM,heading,height,object,roadX,upcomingStation} from '../world'
import {cleared,rewards} from './combat'
import {newRun} from './run'
import type {Run} from './run'
import {settleRoadStep} from './outcome'
import {capturePoses,presentPose} from './presentation'

const dt=1/60
const stepTolerance=1e-10
const checkpointCredits=1
const checkpointRewardDistanceM=150
const stationEntryDistanceM=18
const stationViewDistanceM=175
const ok:CommandResult={ok:true}
const fail=(reason:'phase'|'unavailable'|'unaffordable'|'stale'):CommandResult=>({ok:false,reason})
export function createGame(options:{storage?:SavePort}={}):Game{
  const loaded=load(options.storage)
  let save=loaded.save,storage=loaded.status,phase:Phase='garage',r:Run|null=null,serial=0,offerSerial=0
  let offer:UiSnapshot['offer']=null,result:ResultView|null=null,acc=0,telemetry=0,events:GameEvent[]=[]
  let previousPoses:ReturnType<typeof capturePoses>|undefined,renderCarry=0,cameraSnapId=0
  const listeners=new Set<()=>void>(),garage=newRun(0,save)
  function snapPresentation(){previousPoses=undefined;renderCarry=0;cameraSnapId++}
  const eventPriority=(event:GameEvent)=>event.kind!=='perkFx'?2:event.critical?1:0
  function emit(event:GameEvent){
    if(events.length>=256){
      let oldestLowest=0,lowestPriority=eventPriority(events[0])
      for(let i=1;i<events.length&&lowestPriority>0;i++){
        const priority=eventPriority(events[i])
        if(priority<lowestPriority){oldestLowest=i;lowestPriority=priority}
      }
      if(eventPriority(event)<lowestPriority)return
      events.splice(oldestLowest,1)
    }
    events.push(event)
  }
  function persist(){if(!options.storage)return;try{options.storage.write(JSON.stringify(save));storage='ok'}catch{storage='unavailable'}}
  const atServicedBay=(a:Run)=>!!a.bay&&a.used.has(a.bay.id)&&distance(a.truck.pose.position,a.bay.pose.position)<stationEntryDistanceM
  function stationCandidates(a:Run){
    const {z}=a.truck.pose.position
    const current=upcomingStation(a.seed,z),earlier=upcomingStation(a.seed,z-stationEntryDistanceM)
    return (current.id===earlier.id?[current]:[earlier,current]).filter(bay=>!a.used.has(bay.id)&&(a.mode==='endless'||bay.pose.position.z<finishM))
  }
  function towDestination(a:Run){
    const z=a.truck.pose.position.z
    let bay=upcomingStation(a.seed,z)
    while(bay.pose.position.z<=z||a.used.has(bay.id))bay=upcomingStation(a.seed,bay.pose.position.z+17)
    return a.mode==='campaign'&&bay.pose.position.z>=finishM?null:bay
  }
  function nearby(a:Run){
    if(atServicedBay(a))return null
    return stationCandidates(a).find(bay=>distance(a.truck.pose.position,bay.pose.position)<stationEntryDistanceM)??null
  }
  const canRecover=(a:Run)=>a.truck.stuck>1.5||Math.abs(a.truck.pose.position.x-roadX(a.seed,a.truck.pose.position.z))>25||(a.mode==='campaign'&&a.truck.pose.position.z>finishM)
  const rerollCost=(a:Run)=>offer&&!a.rerolled&&canReroll(a.perks,offer.cards)?50:null
  function snapshot():UiSnapshot{
    const p=save.parts
    return {phase,storage,save:{...save,preferences:{...save.preferences},parts:{...p},ownedVehicleIds:[...save.ownedVehicleIds]},shop:shop(p),vehicles:vehicleQuotes(save),offer,result,
      run:r&&{seed:r.seed,mode:r.mode,distanceM:r.distanceM,finishM:r.mode==='campaign'?finishM:null,speedKph:Math.hypot(r.truck.velocity.x,r.truck.velocity.z)*3.6,stage:r.stage,wavesCompleted:r.wavesCompleted,creditsEarned:r.creditsEarned,fuel:r.fuel,maxFuel:maxFuel(p),durability:r.durability,maxDurability:maxHull(p),shield:r.shield,maxShield:value(r.perks,'shield'),xp:r.xp,nextXp:r.nextXp,kills:{...r.kills},perks:{...r.perks},canEnterStation:phase==='driving'&&!!nearby(r),canRecover:phase==='driving'&&canRecover(r)},
      station:r&&phase==='station'&&r.bay?{id:r.bay.id,nextStage:r.stage+1,creditsAwarded:r.creditsAwarded,freeRepairApplied:r.repairApplied,repairCost:r.durability<maxHull(p)?75:null,rerollCost:rerollCost(r),canDepart:offer===null}:null}
  }
  let ui=snapshot()
  function publish(){telemetry=0;ui=snapshot();for(const f of listeners)f()}
  function deal(a:Run){const cards=draw(a.perks,a.last,a.cardRandom);if(cards.length){offer={id:++offerSerial,cards};return true}save.scrap+=50;a.earned+=50;persist();return false}
  function level(a:Run){if(a.xp<a.nextXp)return;a.xp-=a.nextXp;a.nextXp+=2;if(deal(a))phase='perk'}
  function finish(a:Run,outcome:'defeat'|'victory'){
    phase=outcome;offer=null;stop(a.truck);result={outcome,distanceM:a.distanceM,kills:{...a.kills},scrapEarned:a.earned,wavesCompleted:a.wavesCompleted,creditsEarned:a.creditsEarned,damageDealt:a.dealt,damageTaken:a.taken,highestStage:a.stage,perks:{...a.perks},newDistanceRecord:a.distanceM>a.recordBefore}
    if(!a.counted){save.completedRuns++;a.counted=true}if(outcome==='victory')save.endlessUnlocked=true
    save.bestDistanceM=Math.max(save.bestDistanceM,a.distanceM);persist();emit({kind:outcome})
  }
  function arrive(a:Run,bay:WorldObject,paidTow=false){
    if(a.used.has(bay.id))return
    a.used.add(bay.id);a.bay=bay;a.clearedBays.push({...bay.pose.position});a.mobs.clear(bay.pose.position)
    a.creditsAwarded=0
    if(!paidTow&&a.checkpointProgressM-a.lastRewardProgressM>=checkpointRewardDistanceM){
      a.lastRewardProgressM=a.checkpointProgressM;a.creditsAwarded=checkpointCredits
      a.wavesCompleted++;a.creditsEarned+=checkpointCredits;save.lifetimeWavesCompleted++;save.credits+=checkpointCredits
    }
    stop(a.truck);a.truck.pose.position={...bay.pose.position};a.truck.pose.yaw=heading(a.seed,bay.pose.position.z)
    a.land.update(a.truck.pose.position)
    a.remains.reset(a.truck.pose);a.remains.prune(a.truck.pose.position)
    a.fuel=maxFuel(save.parts);a.repairApplied=Math.min(maxHull(save.parts)-a.durability,maxHull(save.parts)*.2);a.durability+=a.repairApplied;a.rerolled=false
    phase='station';deal(a);persist();emit({kind:'stationArrival'})
  }
  function step(a:Run,input:DriveInput){
    const t=a.truck, p=t.pose.position
    if(phase==='autoTravel'&&a.bay){
      a.travel=Math.min(1,a.travel+dt/4);const f=a.travel*a.travel*(3-2*a.travel),dest=a.bay.pose.position
      const x=a.from.x+(dest.x-a.from.x)*f,z=a.from.z+(dest.z-a.from.z)*f
      t.velocity={x:(x-p.x)/dt,y:0,z:(z-p.z)/dt};t.pose.yaw=Math.atan2(dest.x-a.from.x,dest.z-a.from.z);p.x=x;p.z=z;p.y=height(a.seed,x,z);a.land.update(p)
      a.remains.reset();a.remains.prune(p)
      if(a.travel>=1)arrive(a,a.bay,true);return
    }
    const before={...p},oldScrap=save.scrap,priorDistanceM=a.distanceM
    a.fuel=Math.max(0,a.fuel-drive(t,a.seed,save.parts,input,save.preferences.autoAccelerate,dt));a.land.update(p);a.mobs.update(p,a.stage,dt)
    const priorRemains=a.remains.getView()
    const outcome=settleRoadStep(a,save,before,emit,dt)
    for(const at of a.remains.update(t.pose,t.velocity,t.speed,factor=>{t.speed*=factor;t.velocity.x*=factor;t.velocity.z*=factor},priorRemains))emit({kind:'perkFx',perkId:'remains-pop',at})
    if(outcome==='defeat'||outcome==='victory'){finish(a,outcome);return}
    a.checkpointProgressM+=Math.max(0,a.distanceM-priorDistanceM)
    if(outcome==='outOfFuel'){
      if(oldScrap!==save.scrap)persist()
      const bay=towDestination(a)
      stop(t)
      if(save.credits<1||!bay){finish(a,'defeat');return}
      a.bay=bay;phase='outOfFuel';return
    }
    rewards(a,save,dt,emit);if(oldScrap!==save.scrap)persist()
    if(a.fuel<maxFuel(save.parts)*.18&&!a.low){a.low=true;emit({kind:'lowFuel'})}else if(a.fuel>maxFuel(save.parts)*.22)a.low=false
    if(!atServicedBay(a))level(a)
  }
  function dispatch(c:GameCommand):CommandResult{
    const a=r,priorPhase=phase
    switch(c.type){
      case 'preferences': for(const k of Object.keys(save.preferences) as (keyof typeof save.preferences)[]){const v=c.patch[k];if(typeof v==='boolean')save.preferences[k]=v}persist();break
      case 'resetSave':if(phase!=='garage')return fail('phase');save=freshSave();persist();break
      case 'start':if(!['garage','defeat','victory'].includes(phase))return fail('phase');r=newRun((c.seed??Math.random()*2147483647)|0,save);serial++;result=null;offer=null;events=[];phase='driving';break
      case 'pause':if(phase!=='driving')return fail('phase');phase='paused';break
      case 'resume':if(phase!=='paused')return fail('phase');phase='driving';break
      case 'garage':if(!['paused','defeat','victory'].includes(phase))return fail('phase');if(a){save.bestDistanceM=Math.max(a.distanceM,save.bestDistanceM);persist()}r=null;result=null;offer=null;phase='garage';break
      case 'endless':if(phase!=='victory'&&phase!=='garage')return fail('phase');if(!save.endlessUnlocked)return fail('unavailable');if(!r){r=newRun((Math.random()*2147483647)|0,save);serial++}r.mode='endless';result=null;phase='driving';break
      case 'buy':{
        if(phase!=='station'&&phase!=='garage')return fail('phase');const q=shop(save.parts).find(q=>q.id===c.part);if(!q||q.cost===null)return fail('unavailable');if(save.scrap<q.cost)return fail('unaffordable');save.scrap-=q.cost;save.parts[c.part]++
        if(a&&c.part==='tank')a.fuel=maxFuel(save.parts);if(a&&c.part==='chassis')a.durability+=20;persist();break}
      case 'buyVehicle':{
        if(phase!=='garage')return fail('phase')
        if(!vehicleIds.includes(c.vehicleId)||save.ownedVehicleIds.includes(c.vehicleId))return fail('unavailable')
        const {price}=fleet[c.vehicleId]
        if(save.credits<price)return fail('unaffordable')
        save.credits-=price;save.ownedVehicleIds.push(c.vehicleId);persist();break
      }
      case 'selectVehicle':
        if(phase!=='garage')return fail('phase')
        if(!save.ownedVehicleIds.includes(c.vehicleId))return fail('unavailable')
        save.selectedVehicleId=c.vehicleId;persist();break
      case 'acceptTow':
        if(!a||phase!=='outOfFuel')return fail('phase')
        if(!a.bay)return fail('unavailable')
        if(save.credits<1)return fail('unaffordable')
        save.credits--;persist();a.travel=0;a.from={...a.truck.pose.position};phase='autoTravel';break
      case 'declineTow':
        if(!a||phase!=='outOfFuel')return fail('phase')
        finish(a,'defeat');break
      case 'recover':if(!a||phase!=='driving')return fail('phase');if(!canRecover(a))return fail('unavailable');recover(a.truck,a.seed,a.mode==='campaign'?Math.min(finishM-12,a.truck.pose.position.z):a.truck.pose.position.z);a.land.update(a.truck.pose.position);a.remains.reset(a.truck.pose);a.remains.prune(a.truck.pose.position);break
      case 'enterStation':{if(!a||phase!=='driving')return fail('phase');const bay=nearby(a);if(!bay)return fail('unavailable');arrive(a,bay);break}
      case 'repair':if(!a||phase!=='station')return fail('phase');if(a.durability>=maxHull(save.parts))return fail('unavailable');if(save.scrap<75)return fail('unaffordable');save.scrap-=75;a.durability=maxHull(save.parts);persist();break
      case 'reroll':{
        if(!a||phase!=='station')return fail('phase')
        const cost=rerollCost(a)
        if(!offer||cost===null)return fail('unavailable')
        if(save.scrap<cost)return fail('unaffordable')
        offer={id:++offerSerial,cards:draw(a.perks,a.last,a.cardRandom,offer.cards)}
        save.scrap-=cost;a.rerolled=true;persist();break
      }
      case 'choosePerk':{if(!a||(phase!=='station'&&phase!=='perk'))return fail('phase');if(!offer||offer.id!==c.offerId)return fail('stale');const card=offer.cards.find(x=>x.id===c.perk);if(!card)return fail('unavailable');a.perks[card.id]=card.nextLevel;a.last=card.id;if(card.id==='shield')a.shield=value(a.perks,'shield');offer=null;emit({kind:'perkFx',perkId:card.id,at:{...a.truck.pose.position}});if(phase==='perk'){phase='driving';level(a)}break}
      case 'depart':
        if(!a||phase!=='station'||!a.bay)return fail('phase')
        if(offer)return fail('unavailable')
        stop(a.truck);a.truck.stuck=0
        a.remains.reset(a.truck.pose);a.remains.prune(a.truck.pose.position)
        a.stage++;a.stageFuel=0;a.reserveUsed=false;a.low=false;phase='driving';break
    }
    if(r!==a||phase!==priorPhase||c.type==='recover'||c.type==='depart')snapPresentation()
    else if(previousPoses)renderCarry=Math.min(dt,renderCarry+Math.max(0,acc))
    acc=0;publish();return ok
  }
  function scene(presentation:boolean):SceneFrame{
    const a=r??garage,t=a.truck,p=t.pose.position,objects=a.land.scenery.filter(o=>!a.consumed.has(o.id)&&!cleared(a,o))
    const previous=presentation?previousPoses:undefined,alpha=Math.min(1,Math.max(0,(acc+renderCarry)/dt))
    if(r){
      for(const [id,e] of a.mobs.active)objects.push(presentation?{...e.view,pose:presentPose(e.view.pose,previous?.enemies.get(id),alpha)}:e.view)
      for(const bay of stationCandidates(a))if(distance(p,bay.pose.position)<stationViewDistanceM)objects.push(bay)
      if(a.bay&&(phase==='autoTravel'||distance(p,a.bay.pose.position)<stationViewDistanceM)&&!objects.some(o=>o.id===a.bay?.id))objects.push(a.bay)
      if(a.mode==='campaign'&&Math.abs(p.z-finishM)<180)objects.push(object(a.seed,'gate','gate',roadX(a.seed,finishM),finishM,heading(a.seed,finishM)))
    }
    return {runId:r?serial:null,phase,truck:{pose:presentation?presentPose(t.pose,previous?.truck,alpha):t.pose,velocity:t.velocity,parts:save.parts,shield:a.shield,vehicleId:r?t.vehicleId:save.selectedVehicleId},chunks:a.land.chunks,objects,remains:a.remains.getView(),fuelFraction:r?a.fuel/maxFuel(save.parts):1,engineLoad:t.load}
  }
  return {dispatch,getUi:()=>ui,subscribeUi(f){listeners.add(f);return ()=>{listeners.delete(f)}},drainEvents(){const out=events;events=[];return out},
    advance(seconds,input){
      if(!r||!Number.isFinite(seconds)||seconds<=0||(phase!=='driving'&&phase!=='autoTravel'))return
      acc+=Math.min(.2,seconds)
      while(acc+stepTolerance>=dt){
        acc-=dt
        const previous:Phase=phase
        previousPoses=acc+stepTolerance<dt?capturePoses(r):undefined
        renderCarry=0
        step(r,input);telemetry+=dt
        if(phase!==previous){acc=0;snapPresentation();publish();break}
        if(telemetry>=.1)publish()
      }
    },
    getScene:()=>scene(false),
    getRenderScene:()=>({...scene(true),cameraSnapId})
  }
}
