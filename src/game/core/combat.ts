import {enemyStats} from '../../config/balance'
import type {GameEvent,SaveV1,Vec3,WorldObject} from '../contracts'
import type {Enemy} from '../enemies'
import {value} from '../progression'
import {enforceForestBoundary,maxFuel,maxHull} from '../vehicle'
import {distance,height} from '../world'
import type {Run} from './run'

type Emit=(event:GameEvent)=>void
type Impact={e:Enemy;n:number;push?:{x:number;z:number;distance:number;slow:number}}
const truckWidth=1.3,truckLength=2.5
function truckPoint(pose:WorldObject['pose'],x:number,y:number,z:number):Vec3{
  const {position:p,yaw}=pose,sin=Math.sin(yaw),cos=Math.cos(yaw)
  return {x:p.x+x*cos+z*sin,y:p.y+y,z:p.z-x*sin+z*cos}
}
function rearWheels(seed:number,pose:WorldObject['pose']):readonly [Vec3,Vec3]{
  const wheel=(x:number)=>{
    const p=truckPoint(pose,x,0,-1.52)
    return {...p,y:height(seed,p.x,p.z)}
  }
  return [wheel(-1.04),wheel(1.04)]
}
function circleContact(p:WorldObject['pose'],q:WorldObject['pose']['position'],radius:number){
  const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw),dx=q.x-p.position.x,dz=q.z-p.position.z
  const x=dx*cos-dz*sin,z=dx*sin+dz*cos
  const gapX=Math.max(Math.abs(x)-truckWidth,0),gapZ=Math.max(Math.abs(z)-truckLength,0)
  return Math.hypot(gapX,gapZ)<radius
}
function sceneryContact(p:WorldObject['pose'],o:WorldObject,padding=0){
  const dimensions:Record<string,[number,number]>={building:[3.3,4.83],tree:[.4,.4],barrier:[1.65,.53],wreck:[1.05,2.1]}
  const size=dimensions[o.kind==='deadTree'?'tree':o.kind]
  if(!size)return null
  const a=[{x:Math.cos(p.yaw),z:-Math.sin(p.yaw)},{x:Math.sin(p.yaw),z:Math.cos(p.yaw)}]
  const b=[{x:Math.cos(o.pose.yaw),z:-Math.sin(o.pose.yaw)},{x:Math.sin(o.pose.yaw),z:Math.cos(o.pose.yaw)}]
  const dx=p.position.x-o.pose.position.x,dz=p.position.z-o.pose.position.z
  let depth=Infinity,normal={x:0,z:0}
  for(const axis of [...a,...b]){
    const dot=(u:{x:number;z:number},v:{x:number;z:number})=>u.x*v.x+u.z*v.z
    const separation=dx*axis.x+dz*axis.z
    const overlap=truckWidth*Math.abs(dot(axis,a[0]!))+truckLength*Math.abs(dot(axis,a[1]!))+size[0]*o.scale.x*Math.abs(dot(axis,b[0]!))+size[1]*o.scale.z*Math.abs(dot(axis,b[1]!))+padding-Math.abs(separation)
    if(overlap<=0)return null
    if(overlap<depth){depth=overlap;const sign=separation<0?-1:1;normal={x:axis.x*sign,z:axis.z*sign}}
  }
  return {depth,normal}
}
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
export function contacts(r:Run,s:SaveV1,emit:Emit,dt:number,prior?:Vec3){
  const t=r.truck,p=t.pose.position,hits:Impact[]=[]
  const start={...(prior??p)},velocity={x:t.velocity.x,z:t.velocity.z}
  for(const o of r.land.scenery){
    if(o.kind==='fuel'||o.kind==='repair')continue
    const contact=sceneryContact(t.pose,o)
    if(cleared(r,o)){r.contacts.delete(o.id);continue}
    if(!contact){if(!sceneryContact(t.pose,o,.65))r.contacts.delete(o.id);continue}
    const {normal,depth}=contact
    if(!r.contacts.has(o.id)){
      r.contacts.add(o.id);damage(r,s,Math.abs(t.speed)*((o.kind==='tree'||o.kind==='deadTree')?.25:o.kind==='wreck'?.6:1),emit)
      t.speed*=.3+.07*s.parts.suspension
    }
    p.x+=normal.x*(depth+.001);p.z+=normal.z*(depth+.001)
    enforceForestBoundary(t,r.seed)
    if(t.velocity.x*normal.x+t.velocity.z*normal.z<0){t.velocity.x=0;t.velocity.z=0;t.speed*=.65}
    if(r.durability===0)return hits
  }
  const end={...p}
  for(const e of r.mobs.active.values()){
    const q=e.view.pose.position,radius=(e.kind==='brute'?.8:.5)*Math.max(e.view.scale.x,e.view.scale.z)
    const moveX=end.x-start.x,moveZ=end.z-start.z,steps=Math.max(1,Math.ceil(Math.hypot(moveX,moveZ)/Math.max(.1,radius*.5)))
    let contactPosition:Vec3|undefined
    for(let i=0;i<=steps;i++){
      const fraction=i/steps,position={...end,x:start.x+moveX*fraction,z:start.z+moveZ*fraction}
      if(circleContact({...t.pose,position},q,radius)){contactPosition=position;break}
    }
    if(!contactPosition&&!circleContact(t.pose,q,radius)){
      if(!circleContact(t.pose,q,radius+.75)){e.touch=false;e.contactTime=0}
      continue
    }
    contactPosition??=p
    const sin=Math.sin(t.pose.yaw),cos=Math.cos(t.pose.yaw),dx=q.x-contactPosition.x,dz=q.z-contactPosition.z
    const x=dx*cos-dz*sin,z=dx*sin+dz*cos
    let nx=x-Math.max(-truckWidth,Math.min(truckWidth,x)),nz=z-Math.max(-truckLength,Math.min(truckLength,z))
    if(!nx&&!nz){
      if(truckWidth-Math.abs(x)<truckLength-Math.abs(z))nx=x<0?-1:1
      else nz=z<0?-1:1
    }
    const length=Math.hypot(nx,nz),normalX=(nx*cos+nz*sin)/length,normalZ=(-nx*sin+nz*cos)/length
    const closing=Math.max(0,velocity.x*normalX+velocity.z*normalZ-(e.push?.x??0)*normalX-(e.push?.z??0)*normalZ)
    const collision=!e.touch
    if(!collision)e.contactTime+=dt
    const attack=collision||e.contactTime+1e-9>=1.5
    if(attack){e.touch=true;e.contactTime=0}
    const impact=collision&&closing>=3?closing*2.1*(1+.2*s.parts.bumper):0
    const incoming=attack?damage(r,s,enemyStats[e.kind].contact,emit):0
    const currentX=(q.x-p.x)*cos-(q.z-p.z)*sin,currentZ=(q.x-p.x)*sin+(q.z-p.z)*cos
    const extent=truckWidth*Math.abs(nx/length)+truckLength*Math.abs(nz/length)+radius
    const penetration=Math.max(0,extent-currentX*nx/length-currentZ*nz/length)
    const push=closing>0?{x:normalX*closing*.8,z:normalZ*closing*.8,distance:penetration+.001,slow:(e.kind==='brute'?.48:.045)*(1-.1*s.parts.suspension)*(collision?1:Math.min(1,dt*3))}:undefined
    if(attack||push)hits.push({e,n:impact+incoming*value(r.perks,'retribution')/100,...(push?{push}:{})})
    if(!r.durability)break
  }
  return hits
}
function makeStrike(r:Run,s:SaveV1,emit:Emit,canRecycle:boolean){
  const perk=(id:string)=>value(r.perks,id)
  return function strike(e:Enemy,n:number,burst=true):boolean|undefined{
    if(!e.hp||n<=0)return
    const critical=r.combatRandom()*100<perk('critical')
    if(critical)n*=2
    if(e.hp-n<=e.max*perk('execute')/100)n=e.hp
    const actual=Math.min(e.hp,n);e.hp-=actual;r.dealt+=actual
    if(critical)emit({kind:'perkFx',perkId:'critical-hit',at:{...e.view.pose.position},strength:actual,critical:true})
    if(r.durability>0)heal(r,s,actual*perk('vampire')/100)
    if(e.hp>0)return critical
    r.remains.spawn(e.view.pose.position,e.kind)
    r.mobs.remove(e);r.kills[e.kind]++;s.lifetimeKills++
    const b=enemyStats[e.kind],scrap=Math.round(b.scrap*(1+perk('salvage')/100));s.scrap+=scrap;r.earned+=scrap;r.xp+=b.xp
    emit({kind:'kill',at:{...e.view.pose.position},strength:e.kind==='brute'?1:.45})
    if(canRecycle&&(r.kills.walker+r.kills.runner+r.kills.brute)%10===0)addFuel(r,s,perk('recycler'))
    if(burst&&r.combatRandom()*100<perk('infection')){
      emit({kind:'perkFx',perkId:'infection',at:{...e.view.pose.position}})
      for(const other of r.mobs.active.values())if(distance(other.view.pose.position,e.view.pose.position)<8)strike(other,80,false)
    }
    return critical
  }
}
export function settleImpacts(r:Run,s:SaveV1,hits:Impact[],emit:Emit,canRecycle:boolean){
  if(!hits.length)return
  const strike=makeStrike(r,s,emit,canRecycle)
  for(const {e,n} of hits)strike(e,n,canRecycle)
  for(const {e,push} of hits){
    if(!push||e.hp<=0||r.mobs.active.get(e.view.id)!==e)continue
    const magnitude=Math.hypot(push.x,push.z),position=e.view.pose.position
    position.x+=push.x/magnitude*push.distance;position.z+=push.z/magnitude*push.distance
    position.y=height(r.seed,position.x,position.z)
    e.push={x:push.x,z:push.z}
    const factor=1-push.slow,t=r.truck
    t.speed*=factor;t.velocity.x*=factor;t.velocity.z*=factor
  }
}
export function rewards(r:Run,s:SaveV1,dt:number,emit:Emit){
  const t=r.truck,p=t.pose.position,perk=(id:string)=>value(r.perks,id)
  const prior=r.combatTime;r.combatTime+=dt;r.quiet+=dt
  const pulse=(period:number)=>Math.floor(prior/period)!==Math.floor(r.combatTime/period)
  if(r.quiet>=5)r.shield=Math.min(perk('shield'),r.shield+dt*9)
  if(pulse(.25)){
    const strike=makeStrike(r,s,emit,true)
    r.trail=r.trail.filter(t=>t.expires>r.combatTime)
    const trailDamage=perk('trail'), chainTargets=Math.floor(prior*4)%12===11?perk('chain'):0
    const trailPoint=trailDamage?{...p}:null
    if(trailPoint)r.trail.push({p:trailPoint,expires:r.combatTime+2.5})
    let chainSource:Vec3|undefined,chainHits=0
    const near=[...r.mobs.active.values()].filter(e=>distance(p,e.view.pose.position)<28).sort((a,b)=>distance(p,a.view.pose.position)-distance(p,b.view.pose.position))
    const target=near[0]
    const effect=(id:string,e:Enemy,n:number,from?:Vec3)=>{
      const critical=strike(e,n)
      if(critical===undefined)return
      const at={...e.view.pose.position}
      if(!from){emit({kind:'perkFx',perkId:id,at,strength:.5});return}
      const to={...at,y:at.y+.8*e.view.scale.y}
      emit({kind:'perkFx',perkId:id,at,strength:.5,attack:{from,to,targetId:e.view.id},critical})
      return to
    }
    if(target){
      r.lockTime=r.lastTarget===target.view.id?r.lockTime+.25:0;r.lastTarget=target.view.id
      const bonus=1+Math.min(1,r.lockTime/2)*perk('lock')/100
      effect('gun',target,perk('gun')*.25*bonus,truckPoint(t.pose,0,2.4,.75))
      effect('drone',target,perk('drone')*.25*bonus,truckPoint(t.pose,1.8,3.8,-.4))
    }
    const shockDamage=Math.floor(prior*4)%20===19?perk('shock'):0
    if(shockDamage>0)emit({kind:'perkFx',perkId:'shock-wave',at:{...p},strength:.5})
    for(const e of near){
      const q=e.view.pose.position,d=distance(p,q),forward=(q.x-p.x)*Math.sin(t.pose.yaw)+(q.z-p.z)*Math.cos(t.pose.yaw)
      if(d<13&&forward>d*.67)effect('flame',e,perk('flame')*.25,truckPoint(t.pose,0,1.25,2.4))
      if(trailDamage&&r.trail.some(t=>distance(t.p,q)<3))effect('trail',e,trailDamage*.25)
      if(shockDamage>0&&d<14)strike(e,shockDamage)
      if(chainHits<chainTargets&&e.hp){
        if(!chainSource)emit({kind:'perkFx',perkId:'chain-start',at:{...p}})
        chainSource=effect('chain',e,72,chainSource??truckPoint(t.pose,0,1.5,0))
        chainHits++
      }
    }
    if(trailPoint)emit({kind:'perkFx',perkId:'trail-ground',at:trailPoint,wheels:rearWheels(r.seed,t.pose)})
  }
  for(const o of r.land.scenery){
    if((o.kind!=='fuel'&&o.kind!=='repair')||r.consumed.has(o.id))continue
    const pickupRadius=(o.kind==='fuel'?.6:.85)*Math.max(o.scale.x,o.scale.z)
    if(!circleContact(t.pose,o.pose.position,pickupRadius)&&distance(p,o.pose.position)>perk('magnet'))continue
    r.consumed.add(o.id);const scale=.2*(1+perk('recovery')/100)
    if(o.kind==='fuel')addFuel(r,s,scale*maxFuel(s.parts));else heal(r,s,scale*maxHull(s.parts))
    emit({kind:'pickup',at:{...o.pose.position}})
  }
}
