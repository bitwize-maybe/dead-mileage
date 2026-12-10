import {bruteShare,enemyStats,population,runnerShare,spawnsPerBucket} from '../../config/balance'
import type {EnemyKind,Vec3,WorldObject} from '../contracts'
import {randomStream} from '../progression'
import {distance,height,object,roadX} from '../world'

export type Enemy={view:WorldObject;kind:EnemyKind;hp:number;max:number;touch:boolean;contactTime:number;clock:number;push?:{x:number;z:number}}
const bucket=(z:number)=>Math.floor(z/32)
const activeRange=184
const clearRadius=34

export function enemies(seed:number){
  const active=new Map<string,Enemy>(),generated=new Map<number,{stage:number;count:number}>(),dormant=new Map<number,Map<string,Enemy>>()
  const clearZones=new Map<number,Vec3[]>()
  let furthestSegment=0
  function cleared(p:Vec3){
    const region=bucket(p.z)
    for(let i=region-2;i<=region+2;i++)if(clearZones.get(i)?.some(zone=>distance(zone,p)<clearRadius))return true
    return false
  }
  function park(e:Enemy){
    const region=bucket(e.view.pose.position.z)
    let records=dormant.get(region)
    if(!records){records=new Map();dormant.set(region,records)}
    records.set(e.view.id,e)
  }
  function update(p:Vec3,stage:number,dt:number){
    const index=Math.min(stage,population.length-1),segment=bucket(p.z)
    const activeLimit=population[index]
    furthestSegment=Math.max(furthestSegment,segment)
    for(const [id,e] of active){
      if(distance(p,e.view.pose.position)<=activeRange)continue
      active.delete(id);e.touch=false;e.contactTime=0;park(e)
    }
    for(let i=Math.max(1,segment-4);i<=segment+5;i++){
      const previous=generated.get(i)
      if(previous&&(i<=furthestSegment||previous.stage>=index))continue
      const firstStage=previous?previous.stage+1:index
      let generatedCount=previous?.count??0
      for(let level=firstStage;level<=index;level++){
        const rand=randomStream(seed^Math.imul(i,0x45d9f3b)^82513)
        const [min,max]=spawnsPerBucket[level],count=min+Math.floor(rand()*(max-min+1))
        for(let j=0;j<count;j++){
          const roll=rand(),kind:EnemyKind=roll<bruteShare[level]?'brute':roll<bruteShare[level]+runnerShare[level]?'runner':'walker'
          const z=i*32+rand()*22,x=roadX(seed,z)+(rand()-.5)*18,id=`mob:${i}:${j}`,hp=enemyStats[kind].hp
          const e={view:object(seed,id,kind,x,z,rand()*6.28),kind,hp,max:hp,touch:false,contactTime:0,clock:rand()*4}
          if(j>=generatedCount&&!cleared(e.view.pose.position))park(e)
        }
        generatedCount=Math.max(generatedCount,count)
      }
      generated.set(i,{stage:index,count:generatedCount})
    }
    function activate(region:number){
      const records=dormant.get(region)
      if(!records)return
      for(const [id,e] of records){
        if(active.size>=activeLimit)break
        if(distance(p,e.view.pose.position)>activeRange)continue
        records.delete(id);active.set(id,e)
      }
      if(!records.size)dormant.delete(region)
    }
    activate(segment)
    for(let i=1;i<=6&&active.size<activeLimit;i++){activate(segment+i);activate(segment-i)}
    for(const e of active.values()){
      const pos=e.view.pose.position
      if(e.push){
        const decay=Math.exp(-3*dt),travel=(1-decay)/3
        pos.x+=e.push.x*travel;pos.z+=e.push.z*travel
        e.push.x*=decay;e.push.z*=decay
        if(Math.hypot(e.push.x,e.push.z)<.1)e.push=undefined
        pos.y=height(seed,pos.x,pos.z)
        continue
      }
      const d=distance(pos,p)
      if(d<.1||d>26)continue
      e.clock+=dt
      const speed=e.kind==='walker'?.95:e.kind==='brute'?.72:e.clock%3.2>2.25?6:1.25
      const step=Math.min(d,speed*dt),dx=p.x-pos.x,dz=p.z-pos.z
      e.view.pose.yaw=Math.atan2(dx,dz);pos.x+=dx/d*step;pos.z+=dz/d*step;pos.y=height(seed,pos.x,pos.z)
    }
  }
  function remove(e:Enemy){
    active.delete(e.view.id)
    dormant.get(bucket(e.view.pose.position.z))?.delete(e.view.id)
  }
  function clear(p:Vec3){
    const region=bucket(p.z),zones=clearZones.get(region)??[]
    zones.push({...p});clearZones.set(region,zones)
    for(const e of active.values())if(distance(p,e.view.pose.position)<clearRadius)remove(e)
    for(let i=region-2;i<=region+2;i++){
      const records=dormant.get(i)
      if(records)for(const e of records.values())if(distance(p,e.view.pose.position)<clearRadius)remove(e)
    }
  }
  return {active,update,clear,remove}
}
