import {enemyStats} from '../../config/balance'
import type {GameEvent,SaveV1,WorldObject} from '../contracts'
import type {Enemy} from '../enemies'
import {value} from '../progression'
import {maxFuel,maxHull} from '../vehicle'
import {distance} from '../world'
import type {Run} from './run'

type Emit=(event:GameEvent)=>void
export function addFuel(r:Run,s:SaveV1,n:number){const max=maxFuel(s.parts),gain=Math.max(0,Math.min(n,max-r.fuel,max*.5-r.stageFuel));r.fuel+=gain;r.stageFuel+=gain}
const heal=(r:Run,s:SaveV1,n:number)=>{r.durability=Math.min(maxHull(s.parts),r.durability+n)}
function damage(r:Run,s:SaveV1,n:number,emit:Emit){
  if(r.combatRandom()*100<value(r.perks,'reactive'))return 0
  let incoming=n*(1-.05*s.parts.armor)
  const absorbed=Math.min(r.shield,incoming);r.shield-=absorbed;incoming-=absorbed
  r.quiet=0;r.taken+=Math.min(incoming,r.durability);r.durability=Math.max(0,r.durability-incoming)
  emit({kind:'impact',strength:Math.min(1,n/22),at:{...r.truck.pose.position}})
  if(r.durability===0&&!r.reserveUsed&&r.perks.reserve){r.reserveUsed=true;heal(r,s,maxHull(s.parts)*value(r.perks,'reserve')/100)}
  return incoming+absorbed
}
export function cleared(r:Run,o:WorldObject){return o.kind!=='fuel'&&o.kind!=='repair'&&r.clearedBays.some(p=>distance(p,o.pose.position)<16)}
export function contacts(r:Run,s:SaveV1,emit:Emit,dt:number){
  const t=r.truck,p=t.pose.position,hits:{e:Enemy;n:number}[]=[]
  for(const o of r.land.scenery){
    if(o.kind==='fuel'||o.kind==='repair')continue
    const q=o.pose.position,d=distance(p,q),radius=({building:4,tree:1.55,barrier:2.2,wreck:2.65} as Record<string,number>)[o.kind]*o.scale.x
    if(d>radius+.65){r.contacts.delete(o.id);continue}
    if(d>=radius||cleared(r,o))continue
    const dx=p.x-q.x,dz=p.z-q.z
    if(!r.contacts.has(o.id)){
      r.contacts.add(o.id);damage(r,s,Math.abs(t.speed)*(o.kind==='tree'?.25:o.kind==='wreck'?.6:1),emit)
      t.speed*=.3+.07*s.parts.suspension
    }
    p.x=q.x+dx/(d||1)*radius;p.z=q.z+dz/(d||1)*radius
    if(t.velocity.x*dx+t.velocity.z*dz<0){t.velocity.x=0;t.velocity.z=0;t.speed*=.65}
    if(r.durability===0)return hits
  }
  for(const e of r.mobs.active.values()){
    const d=distance(p,e.view.pose.position),radius=e.kind==='brute'?2.65:2.05
    if(d>=radius){
      if(d>radius+.75){e.touch=false;e.contactTime=0}
      continue
    }
    const collision=!e.touch
    if(!collision){
      e.contactTime+=dt
      if(e.contactTime+1e-9<1.5)continue
    }
    e.touch=true;e.contactTime=0
    const impact=collision?Math.abs(t.speed)*2.1*(1+.2*s.parts.bumper):0
    const incoming=damage(r,s,enemyStats[e.kind].contact,emit)
    if(collision)t.speed*=1-(e.kind==='brute'?.48:.045)*(1-.1*s.parts.suspension)
    hits.push({e,n:impact+incoming*value(r.perks,'retribution')/100})
    if(!r.durability)break
  }
  return hits
}
function makeStrike(r:Run,s:SaveV1,emit:Emit,canRecycle:boolean){
  const perk=(id:string)=>value(r.perks,id)
  return function strike(e:Enemy,n:number,burst=true){
    if(!e.hp||n<=0)return
    if(r.combatRandom()*100<perk('critical'))n*=2
    if(e.hp-n<=e.max*perk('execute')/100)n=e.hp
    const actual=Math.min(e.hp,n);e.hp-=actual;r.dealt+=actual
    if(r.durability>0)heal(r,s,actual*perk('vampire')/100)
    if(e.hp>0)return
    r.mobs.remove(e);r.kills[e.kind]++;s.lifetimeKills++
    const b=enemyStats[e.kind],scrap=Math.round(b.scrap*(1+perk('salvage')/100));s.scrap+=scrap;r.earned+=scrap;r.xp+=b.xp
    emit({kind:'kill',at:{...e.view.pose.position},strength:e.kind==='brute'?1:.45})
    if(canRecycle&&(r.kills.walker+r.kills.runner+r.kills.brute)%10===0)addFuel(r,s,perk('recycler'))
    if(burst&&r.combatRandom()*100<perk('infection')){
      emit({kind:'perkFx',perkId:'infection',at:{...e.view.pose.position}})
      for(const other of r.mobs.active.values())if(distance(other.view.pose.position,e.view.pose.position)<8)strike(other,20,false)
    }
  }
}
export function settleImpacts(r:Run,s:SaveV1,hits:{e:Enemy;n:number}[],emit:Emit,canRecycle:boolean){
  if(!hits.length)return
  const strike=makeStrike(r,s,emit,canRecycle)
  for(const {e,n} of hits)strike(e,n,canRecycle)
}
export function rewards(r:Run,s:SaveV1,dt:number,emit:Emit){
  const t=r.truck,p=t.pose.position,perk=(id:string)=>value(r.perks,id)
  const prior=r.combatTime;r.combatTime+=dt;r.quiet+=dt
  const pulse=(period:number)=>Math.floor(prior/period)!==Math.floor(r.combatTime/period)
  if(r.quiet>=5)r.shield=Math.min(perk('shield'),r.shield+dt*9)
  if(pulse(.25)){
    const strike=makeStrike(r,s,emit,true)
    r.trail=r.trail.filter(t=>t.expires>r.combatTime)
    if(perk('trail'))r.trail.push({p:{...p},expires:r.combatTime+2.5})
    const near=[...r.mobs.active.values()].filter(e=>distance(p,e.view.pose.position)<28).sort((a,b)=>distance(p,a.view.pose.position)-distance(p,b.view.pose.position))
    const target=near[0],effect=(id:string,e:Enemy,n:number)=>{if(n<=0||!e.hp)return;strike(e,n);emit({kind:'perkFx',perkId:id,at:{...e.view.pose.position},strength:.5})}
    if(target){
      r.lockTime=r.lastTarget===target.view.id?r.lockTime+.25:0;r.lastTarget=target.view.id
      const bonus=1+Math.min(1,r.lockTime/2)*perk('lock')/100
      effect('gun',target,perk('gun')*.25*bonus);effect('drone',target,perk('drone')*.25*bonus)
    }
    for(const [i,e] of near.entries()){
      const q=e.view.pose.position,d=distance(p,q),forward=(q.x-p.x)*Math.sin(t.pose.yaw)+(q.z-p.z)*Math.cos(t.pose.yaw)
      if(d<13&&forward>d*.67)effect('flame',e,perk('flame')*.25)
      if(perk('trail')&&r.trail.some(t=>distance(t.p,q)<3))effect('trail',e,perk('trail')*.25)
      if(Math.floor(prior*4)%20===19&&d<14)effect('shock',e,perk('shock'))
      if(Math.floor(prior*4)%12===11&&i<perk('chain'))effect('chain',e,18)
    }
  }
  for(const o of r.land.scenery){
    if((o.kind!=='fuel'&&o.kind!=='repair')||r.consumed.has(o.id)||distance(p,o.pose.position)>Math.max(2.4,perk('magnet')))continue
    r.consumed.add(o.id);const scale=.2*(1+perk('recovery')/100)
    if(o.kind==='fuel')addFuel(r,s,scale*maxFuel(s.parts));else heal(r,s,scale*maxHull(s.parts))
    emit({kind:'pickup',at:{...o.pose.position}})
  }
}
