import type {EnemyKind,Pose,RemainsPartView,RemainsView,Vec3} from '../contracts'
import {randomStream} from '../progression'
import {distance,height} from '../world'

const maxDistance=200,markSpacing=.8,trailLength=8
const halfWidth=1.3,halfLength=2.5,contactGap=.16
const truckReach=Math.hypot(halfWidth,halfLength)
const sweepSpacing=.25,recoveryStep=.12,slideDamping=.88,maxSlide=.12,minSlide=.002
const partPopDistance=75,popPoolRadius=.65
const partRadii:Record<RemainsPartView['kind'],number>={body:.9,head:.4,limb:.32}
const ground=(seed:number,x:number,z:number):Vec3=>({x,y:height(seed,x,z),z})
const freezePosition=(position:Vec3)=>Object.freeze(position)
const empty=():RemainsView=>Object.freeze({pools:Object.freeze([]),parts:Object.freeze([]),marks:Object.freeze([])})

type Planar={x:number;z:number}
type TruckSample=Planar&{sin:number;cos:number}

function partContact(x:number,z:number,radius:number,truck:TruckSample){
  const px=x-truck.x,pz=z-truck.z
  const localX=px*truck.cos-pz*truck.sin,localZ=px*truck.sin+pz*truck.cos
  const edgeX=Math.abs(localX)-halfWidth,edgeZ=Math.abs(localZ)-halfLength
  const outsideX=Math.max(0,edgeX),outsideZ=Math.max(0,edgeZ),outside=Math.hypot(outsideX,outsideZ)
  const depth=radius-outside-Math.min(0,Math.max(edgeX,edgeZ))
  const nx=(localX<0?-1:1)*(outside>0?outsideX/outside:edgeX>=edgeZ?1:0)
  const nz=(localZ<0?-1:1)*(outside>0?outsideZ/outside:edgeX<edgeZ?1:0)
  return {depth,x:nx*truck.cos+nz*truck.sin,z:-nx*truck.sin+nz*truck.cos}
}

export function createRemains(seed:number,initialPose?:Pose){
  let view=empty(),deathSequence=0,markSequence=0,anchor:Pose|undefined=initialPose&&{...initialPose,position:{...initialPose.position}}
  const trail=[0,0],spacing=[0,0]
  let contacts=new Map<string,boolean>()
  const slides=new Map<string,Planar>()
  const partDrag=new Map<string,number>()
  const publish=(pools:RemainsView['pools'],parts:RemainsView['parts'],marks:RemainsView['marks'])=>{
    view=Object.freeze({pools:Object.freeze(pools),parts:Object.freeze(parts),marks:Object.freeze(marks)})
  }
  const retainPartState=(parts:RemainsView['parts'])=>{
    const ids=new Set(parts.map(part=>part.id))
    for(const id of slides.keys())if(!ids.has(id))slides.delete(id)
    for(const id of contacts.keys())if(!ids.has(id))contacts.delete(id)
    for(const id of partDrag.keys())if(!ids.has(id))partDrag.delete(id)
  }
  const reset=(pose?:Pose)=>{anchor=pose&&{...pose,position:{...pose.position}};trail.fill(0);spacing.fill(0);contacts.clear();slides.clear()}
  const prune=(position:Vec3)=>{
    const pools=view.pools.filter(item=>distance(item.position,position)<=maxDistance)
    const parts=view.parts.filter(item=>distance(item.position,position)<=maxDistance)
    const marks=view.marks.filter(item=>distance(item.position,position)<=maxDistance)
    if(parts.length!==view.parts.length)retainPartState(parts)
    if(pools.length!==view.pools.length||parts.length!==view.parts.length||marks.length!==view.marks.length)publish(pools,parts,marks)
  }
  const spawn=(position:Vec3,kind:EnemyKind)=>{
    const sequence=deathSequence++,random=randomStream(seed^Math.imul(sequence+1,0x45d9f3b)^0x3c6ef372)
    const radius=kind==='brute'?2.1:1.35
    const pool=Object.freeze({id:`pool:${sequence}`,position:freezePosition(ground(seed,position.x,position.z)),radius:radius*(.85+random()*.3)})
    const parts=[...view.parts],size=kind==='brute'?1.25:1
    const addPart=(partKind:RemainsPartView['kind'],x:number,z:number,yaw:number,scale:number)=>{
      const index=parts.length-view.parts.length
      parts.push(Object.freeze({id:`part:${sequence}:${index}`,kind:partKind,position:freezePosition(ground(seed,x,z)),yaw,scale}))
    }
    const bodyYaw=random()*Math.PI*2,bodyScale=size*(.95+random()*.2)
    addPart('body',position.x,position.z,bodyYaw,bodyScale)
    const headOffset=(1.15+random()*.25)*bodyScale
    addPart('head',position.x-Math.sin(bodyYaw)*headOffset,position.z-Math.cos(bodyYaw)*headOffset,random()*Math.PI*2,size*(.95+random()*.2))
    for(let i=0;i<(kind==='brute'?2:1);i++){
      const angle=bodyYaw+(i===0?1:-1)*(.9+random()*1.4),spread=bodyScale*(.85+random()*.6)
      addPart('limb',position.x+Math.sin(angle)*spread,position.z+Math.cos(angle)*spread,random()*Math.PI*2,size*(.8+random()*.35))
    }
    const retained=parts.slice(-256)
    if(retained.length<parts.length)retainPartState(retained)
    publish([...view.pools,pool].slice(-128),retained,view.marks)
  }
  const update=(pose:Pose,velocity:{x:number;z:number},speed:number,slow:(factor:number)=>void,priorView:RemainsView=view):Vec3[]=>{
    const popped:Vec3[]=[],popPools:RemainsView['pools'][number][]=[]
    const position=pose.position
    prune(position)
    const previous=anchor
    anchor={...pose,position:{...position}}
    if(!previous)return popped
    const dx=position.x-previous.position.x,dz=position.z-previous.position.z,length=Math.hypot(dx,dz)
    if(length>10){reset(pose);return popped}
    const nextContacts=new Map<string,boolean>()
    const priorParts=new Set(priorView.parts.map(part=>part.id)),priorPools=new Set(priorView.pools.map(pool=>pool.id))
    const turn=Math.atan2(Math.sin(pose.yaw-previous.yaw),Math.cos(pose.yaw-previous.yaw))
    const sweepLength=length+Math.abs(turn)*truckReach
    const moving=sweepLength>1e-6
    const steps=Math.max(1,Math.ceil(sweepLength/sweepSpacing))
    const stepX=dx/steps,stepZ=dz/steps,stepTurn=turn/steps,pushLimit=(sweepLength+recoveryStep)/steps
    const samples=Array.from({length:steps+1},(_,i)=>{
      const f=i/steps,yaw=previous.yaw+turn*f
      return {x:previous.position.x+dx*f,z:previous.position.z+dz*f,sin:Math.sin(yaw),cos:Math.cos(yaw)}
    })
    let partsChanged=false
    const parts:RemainsPartView[]=[]
    for(const part of view.parts){
      const radius=partRadii[part.kind]*part.scale
      const slide=slides.get(part.id),wasTouching=contacts.has(part.id)
      if(!priorParts.has(part.id)||(!slide&&distance(part.position,previous.position)>length+truckReach+radius+contactGap)){parts.push(part);continue}
      let {x,z}=part.position,hit=false
      let dragged=partDrag.get(part.id)??0
      const slideStepX=(slide?.x??0)/steps,slideStepZ=(slide?.z??0)/steps
      let slideX=(slide?.x??0)*slideDamping,slideZ=(slide?.z??0)*slideDamping
      for(let i=0;i<=steps;i++){
        const truck=samples[i]
        const previousDepth=i>0?partContact(x,z,radius,samples[i-1]).depth:-Infinity
        if(i>0){x+=slideStepX;z+=slideStepZ}
        const contact=partContact(x,z,radius,truck)
        const penetrating=contact.depth>1e-8
        hit=hit||penetrating
        const touching=penetrating||((hit||wasTouching)&&contact.depth>=-.01)
        if(i===0||!touching)continue
        const motionX=stepX+(z-truck.z)*stepTurn,motionZ=stepZ-(x-truck.x)*stepTurn
        const normalMotion=motionX*contact.x+motionZ*contact.z
        const drag=moving?Math.min(1,.4+Math.max(0,contact.depth)/.08)*.3:0
        const tangentX=(motionX-normalMotion*contact.x)*drag,tangentZ=(motionZ-normalMotion*contact.z)*drag
        const push=Math.min(Math.max(0,contact.depth),pushLimit)
        if(moving){
          const slideInContact=previousDepth>=-contactGap&&contact.depth>=-contactGap
          const truckPush=Math.min(push,Math.max(0,contact.depth-partContact(x,z,radius,samples[i-1]).depth))
          const creditedPush=slideInContact?push:truckPush
          dragged+=Math.hypot((slideInContact?slideStepX:0)+contact.x*creditedPush+tangentX,(slideInContact?slideStepZ:0)+contact.z*creditedPush+tangentZ)
        }
        x+=contact.x*push+tangentX;z+=contact.z*push+tangentZ
        if(dragged>=partPopDistance)break
        const normalSlide=slideX*contact.x+slideZ*contact.z
        const impulse=Math.max(normalSlide,0,normalMotion*steps*.35)-normalSlide
        slideX+=contact.x*impulse+tangentX*.35
        slideZ+=contact.z*impulse+tangentZ*.35
      }
      let slowed=contacts.get(part.id)??false
      if(hit&&!slowed&&Math.hypot(velocity.x,velocity.z)>=3&&Math.abs(speed)>=3){slow(.9);slowed=true}
      if(dragged>=partPopDistance){
        const at=freezePosition(ground(seed,x,z))
        popped.push(at)
        popPools.push(Object.freeze({id:`pop:${part.id}`,position:at,radius:popPoolRadius}))
        partDrag.delete(part.id);slides.delete(part.id)
        partsChanged=true
        continue
      }
      if(dragged>0)partDrag.set(part.id,dragged)
      if((hit||contacts.has(part.id))&&partContact(x,z,radius,samples[steps]).depth>=-contactGap)nextContacts.set(part.id,slowed)
      const slideLength=Math.hypot(slideX,slideZ)
      if(slideLength>=minSlide){
        const factor=Math.min(1,maxSlide/slideLength)
        slides.set(part.id,{x:slideX*factor,z:slideZ*factor})
      }else slides.delete(part.id)
      if(x===part.position.x&&z===part.position.z){parts.push(part);continue}
      partsChanged=true
      parts.push(Object.freeze({...part,position:freezePosition(ground(seed,x,z))}))
    }
    contacts=nextContacts
    if(partsChanged){
      const retained=parts.filter(part=>distance(part.position,position)<=maxDistance)
      if(retained.length!==parts.length)retainPartState(retained)
      const pools=popPools.length?[...view.pools,...popPools].slice(-128):view.pools
      publish(pools,retained,view.marks)
    }
    if(length<1e-6)return popped
    const sin=Math.sin(pose.yaw),cos=Math.cos(pose.yaw),marks=[...view.marks]
    const count=Math.max(1,Math.ceil(length/.25)),step=length/count
    for(let i=1;i<=count;i++){
      const f=i/count,x=previous.position.x+dx*f,z=previous.position.z+dz*f
      const tires=[-1,1].map(side=>({x:x+side*1.04*cos-1.52*sin,z:z-side*1.04*sin-1.52*cos}))
      for(let side=0;side<2;side++){
        const tire=tires[side]
        const inBlood=view.pools.some(pool=>priorPools.has(pool.id)&&Math.hypot(tire.x-pool.position.x,tire.z-pool.position.z)<=pool.radius)
        if(inBlood)trail[side]=trailLength
        else trail[side]=Math.max(0,trail[side]-step)
        if(trail[side]<=0){spacing[side]=0;continue}
        spacing[side]+=step
        if(spacing[side]<markSpacing)continue
        spacing[side]%=markSpacing
        marks.push(Object.freeze({id:`mark:${markSequence++}:${side}`,position:freezePosition(ground(seed,tire.x,tire.z)),yaw:pose.yaw}))
      }
    }
    if(marks.length!==view.marks.length)publish(view.pools,view.parts,marks.slice(-512))
    return popped
  }
  return {getView:()=>view,spawn,update,prune,reset}
}
