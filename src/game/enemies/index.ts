import {bruteShare,enemyStats,population,runnerShare} from '../../config/balance'
import type {EnemyKind,Vec3,WorldObject} from '../contracts'
import {randomStream} from '../progression'
import {distance,height,object,roadX} from '../world'

export type Enemy={view:WorldObject;kind:EnemyKind;hp:number;max:number;touch:boolean;contactTime:number;clock:number}
const bucket=(z:number)=>Math.floor(z/32)
const activeRange=184
const clearRadius=34

export function enemies(seed:number){
  const active=new Map<string,Enemy>(),generated=new Set<number>(),dormant=new Map<number,Map<string,Enemy>>()
  const clearZones=new Map<number,Vec3[]>()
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
    const index=Math.min(stage,6),segment=bucket(p.z)
    for(const [id,e] of active){
      if(distance(p,e.view.pose.position)<=activeRange)continue
      active.delete(id);e.touch=false;e.contactTime=0;park(e)
    }
    for(let i=Math.max(1,segment-4);i<=segment+5;i++){
      if(generated.has(i))continue
      generated.add(i)
      const rand=randomStream(seed^Math.imul(i,0x45d9f3b)^82513),count=1+Math.floor(rand()*Math.min(7,2+stage))
      for(let j=0;j<count;j++){
        const roll=rand(),kind:EnemyKind=roll<bruteShare[index]?'brute':roll<bruteShare[index]+runnerShare[index]?'runner':'walker'
        const z=i*32+rand()*22,x=roadX(seed,z)+(rand()-.5)*18,id=`mob:${i}:${j}`,hp=Math.round(enemyStats[kind].hp*1.15**Math.min(stage,60))
        const e={view:object(seed,id,kind,x,z,rand()*6.28),kind,hp,max:hp,touch:false,contactTime:0,clock:rand()*4}
        if(!cleared(e.view.pose.position))park(e)
      }
    }
    function activate(region:number){
      const records=dormant.get(region)
      if(!records)return
      for(const [id,e] of records){
        if(active.size>=population[index])break
        if(distance(p,e.view.pose.position)>activeRange)continue
        records.delete(id);active.set(id,e)
      }
      if(!records.size)dormant.delete(region)
    }
    activate(segment)
    for(let i=1;i<=6&&active.size<population[index];i++){activate(segment+i);activate(segment-i)}
    for(const e of active.values()){
      const pos=e.view.pose.position,d=distance(pos,p)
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
