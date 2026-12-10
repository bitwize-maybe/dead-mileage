import type {ChunkView,Pose,Vec3,WorldObject} from '../contracts'
import {randomStream} from '../progression'

export const finishM=5000
export const forestDriveLimit=41
const roadCenterX=32,stationOffset=14,stationSpacing=750,flatHalfWidth=24
const roadsideSlots=4
const stationClearance=32
const baseFuelChance=.48,bonusFuelChance=baseFuelChance*.75
export const distance=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.z-b.z)
export const pose=(x:number,y:number,z:number,yaw=0):Pose=>({position:{x,y,z},yaw,roll:0,pitch:0})
export const roadX=(_seed:number,_z:number)=>roadCenterX
export const heading=(_seed:number,_z:number)=>0
export function height(seed:number,x:number,z:number){
  const offset=Math.min(1,Math.max(0,(Math.abs(x-roadX(seed,z))-flatHalfWidth)/12))
  return offset*(1.6*Math.sin(x/17+z/29)+1.2*Math.cos(z/18-x/31))
}
export function object(seed:number,id:string,kind:WorldObject['kind'],x:number,z:number,yaw=0,size=1):WorldObject{
  return {id,kind,pose:pose(x,height(seed,x,z),z,yaw),scale:{x:size,y:size,z:size}}
}
function nearStation(z:number){
  const closest=Math.max(stationSpacing,Math.round(z/stationSpacing)*stationSpacing)
  return Math.abs(z-closest)<stationClearance
}
function treeKind(seed:number,side:number,j:number,row:number,k:number,interval:number){
  const offset=randomStream(seed^Math.imul(side,83492791)^Math.imul(j,19349663)^Math.imul(row,73856093)^0x547a70d3)()
  return (k+Math.floor(offset*interval))%interval===0?'deadTree':'tree'
}
function addRoadside(objects:WorldObject[],seed:number,id:string,x:number,z:number,j:number,biome:number){
  for(const side of [-1,1]){
    const forestRandom=randomStream(seed^Math.imul(side,73856093)^Math.imul(j,19349663)^0x5bd1e995)
    for(let row=0;row<2;row++){
      const spacing=row===0?4:8
      for(let k=0;k<64/spacing;k++){
        const sx=roadCenterX+side*(forestDriveLimit+(row===0?1+forestRandom()*1.5:9+forestRandom()*5))
        const sz=z+(k+.5)*spacing+(forestRandom()-.5)*spacing*.6
        const yaw=forestRandom()*6.28,size=.85+forestRandom()*.55
        if(sx>=x&&sx<x+64)objects.push(object(seed,`${id}:f${side}:${row}:${k}`,treeKind(seed,side,j,row,k,8),sx,sz,yaw,size))
      }
    }
    const roadsideRandom=randomStream(seed^Math.imul(side,83492791)^Math.imul(j,19349663)^0x34a1d5b7)
    for(let k=0;k<roadsideSlots;k++){
      const sz=z+(k+.5)*64/roadsideSlots+(roadsideRandom()-.5)*5
      const building=roadsideRandom()<[.42,.25,.58,.4,.32][biome]
      const offset=building?31:side>0?23:14
      const sx=roadCenterX+side*(offset+roadsideRandom()*(building?3:5))
      const yaw=building?side*Math.PI/2+(roadsideRandom()-.5)*.24:roadsideRandom()*6.28
      const size=.85+roadsideRandom()*.25
      if(sx>=x&&sx<x+64&&!(side>0&&nearStation(sz)))objects.push(object(seed,`${id}:r${side}:${k}`,building?'building':treeKind(seed,side,j,2,k,4),sx,sz,yaw,size))
    }
  }
}
function addRoadsideDecor(objects:WorldObject[],seed:number,id:string,z:number,tileSeed:number){
  const rand=randomStream(tileSeed^0x26cf714b)
  for(let k=0;k<2;k++){
    const sz=z+16+k*32+(rand()-.5)*8
    const sx=roadCenterX-11-rand()
    const choice=rand(), sizeRoll=rand()
    const kind=Math.floor(choice*4)%2===0?'sign':'bench'
    const size=.85+(choice<.25?rand():sizeRoll)*.15
    if(nearStation(sz)||Math.abs(sz-finishM)<28)continue
    objects.push(object(seed,`${id}:d${k}`,kind,sx,sz,Math.PI/2,size))
  }
}
function addRoadObstacles(objects:WorldObject[],seed:number,id:string,z:number,tileSeed:number){
  const rand=randomStream(tileSeed^0x372bd391)
  for(let k=0;k<2;k++){
    const sz=z+18+k*30+rand()*8,side=rand()<.5?-1:1
    const kind=rand()<.55?'wreck':'barrier'
    const sx=roadCenterX+side*(5.6+rand()*1.6)
    const yaw=side*(rand()-.5)*.5,size=.9+rand()*.2
    if(sz>=44&&!nearStation(sz)&&Math.abs(sz-finishM)>=28){
      const obstacle=object(seed,`${id}:o${k}`,kind,sx,sz,yaw,size)
      if(kind==='barrier')obstacle.scale.y*=.8
      objects.push(obstacle)
    }
  }
}
export function world(seed:number){
  let key='',chunks:ChunkView[]=[],scenery:WorldObject[]=[]
  const progress=(z:number)=>Math.max(0,z)
  const cache=new Map<string,{chunk:ChunkView;objects:WorldObject[]}>()
  function update(position:Vec3){
    const cx=Math.floor(position.x/64),cz=Math.floor(position.z/64),region=`${cx}:${cz}`
    if(region===key)return
    chunks=[];scenery=[];key=region
    const active=new Set<string>()
    for(let j=cz-2;j<=cz+2;j++)for(let i=cx-2;i<=cx+2;i++){
      const id=`${i}:${j}`,x=i*64,z=j*64
      let tile=cache.get(id)
      if(!tile){
        const tileSeed=seed^Math.imul(i,73856093)^Math.imul(j,19349663)
        const heights:number[]=[],road:ChunkView['road'][number][]=[]
        const biome=Math.min(4,Math.max(0,Math.floor(z/1000)))
        for(let v=0;v<=8;v++){
          for(let u=0;u<=8;u++)heights.push(height(seed,x+u*8,z+v*8))
          const rz=z+v*8,rx=roadX(seed,rz)
          if(i===0)road.push({left:{x:rx-7,y:.055,z:rz},right:{x:rx+7,y:.055,z:rz}})
        }
        const objects:WorldObject[]=[]
        addRoadside(objects,seed,id,x,z,j,biome)
        const rand=randomStream(tileSeed)
        for(let k=0;k<8;k++){
          const sx=x+rand()*64,sz=z+rand()*64
          if(Math.abs(sx-roadCenterX)<forestDriveLimit+16)continue
          objects.push(object(seed,`${id}:s${k}`,treeKind(seed,i,j,3,k,8),sx,sz,rand()*6.28,.75+rand()*.65))
        }
        if(i===0&&j>=0){
          addRoadsideDecor(objects,seed,id,z,tileSeed)
          addRoadObstacles(objects,seed,id,z,tileSeed)
          const pickupRandom=randomStream(tileSeed^0x2d98c531),sz=z+32
          if(j%3===2){
            const side=pickupRandom()<.5?-1:1
            const kind=pickupRandom()<baseFuelChance?'fuel':'repair'
            const offset=pickupRandom()<.2&&!(side>0&&nearStation(sz))?9:2
            objects.push(object(seed,`${id}:p`,kind,roadCenterX+side*offset,sz))
          }else if(j%3===1&&pickupRandom()<bonusFuelChance){
            const side=pickupRandom()<.5||nearStation(sz)?-1:1
            objects.push(object(seed,`${id}:bonusFuel`,'fuel',roadCenterX+side*9,sz))
          }
        }
        tile={chunk:{id,origin:{x,y:0,z},sizeM:64,samplesPerSide:9,heights,biome,road},objects};cache.set(id,tile)
      }
      active.add(id);chunks.push(tile.chunk);scenery.push(...tile.objects)
    }
    for(const id of cache.keys())if(!active.has(id))cache.delete(id)
  }
  return {update,progress,get chunks(){return chunks},get scenery(){return scenery}}
}
export function stationAt(seed:number,z:number,id:string){return object(seed,id,'station',roadX(seed,z)+stationOffset,z)}
export function upcomingStation(seed:number,z:number){const next=Math.max(750,Math.ceil((z-16)/750)*750);return stationAt(seed,next,'bay:'+next)}
export function emergencyStation(seed:number,p:Vec3,campaign:boolean,stage:number,used:Set<string>){
  const existing=upcomingStation(seed,p.z)
  if(!used.has(existing.id)&&distance(existing.pose.position,p)>100&&distance(existing.pose.position,p)<155&&(!campaign||existing.pose.position.z<finishM-25))return existing
  return stationAt(seed,campaign?Math.min(finishM-20,p.z+116):p.z+116,`emergency:${stage}`)
}
