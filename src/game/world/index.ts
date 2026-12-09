import type {ChunkView,Pose,Vec3,WorldObject} from '../contracts'
import {randomStream} from '../progression'

export const finishM=5000
export const distance=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.z-b.z)
export const pose=(x:number,y:number,z:number,yaw=0):Pose=>({position:{x,y,z},yaw,roll:0,pitch:0})
export const roadX=(seed:number,z:number)=>32+3.3*Math.sin(z/62+(seed%100)/16)+2.4*Math.sin(z/115)
export const heading=(seed:number,z:number)=>Math.atan2(roadX(seed,z+1)-roadX(seed,z-1),2)
export function height(seed:number,x:number,z:number){
  const offset=Math.min(1,Math.max(0,(Math.abs(x-roadX(seed,z))-16)/18))
  return offset*(1.6*Math.sin(x/17+z/29)+1.2*Math.cos(z/18-x/31))
}
export function object(seed:number,id:string,kind:WorldObject['kind'],x:number,z:number,yaw=0,size=1):WorldObject{
  return {id,kind,pose:pose(x,height(seed,x,z),z,yaw),scale:{x:size,y:size,z:size}}
}
export function world(seed:number){
  let key='',chunks:ChunkView[]=[],scenery:WorldObject[]=[]
  const arc=[0],spacing=8
  function arcAt(z:number){
    const index=Math.floor(z/spacing)
    while(arc.length<=index+1){
      const end=arc.length*spacing
      arc.push(arc[arc.length-1]+Math.hypot(spacing,roadX(seed,end)-roadX(seed,end-spacing)))
    }
    return arc[index]+(arc[index+1]-arc[index])*(z/spacing-index)
  }
  const routeScale=finishM/arcAt(finishM)
  const progress=(z:number)=>arcAt(Math.max(0,z))*routeScale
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
        const rand=randomStream(seed^Math.imul(i,73856093)^Math.imul(j,19349663)),heights:number[]=[],road:ChunkView['road'][number][]=[]
        const biome=Math.min(4,Math.max(0,Math.floor(z/1000)))
        for(let v=0;v<=8;v++){
          for(let u=0;u<=8;u++)heights.push(height(seed,x+u*8,z+v*8))
          const rz=z+v*8,rx=roadX(seed,rz)
          if(i===0)road.push({left:{x:rx-7,y:.055,z:rz},right:{x:rx+7,y:.055,z:rz}})
        }
        const objects:WorldObject[]=[]
        for(let k=0;k<8;k++){
          const sx=x+rand()*64,sz=z+rand()*64
          if(Math.abs(sx-roadX(seed,sz))<19)continue
          const building=biome!==1&&rand()<(biome===2?.55:.23)
          objects.push(object(seed,`${id}:s${k}`,building?'building':'tree',sx,sz,rand()*6.28,.75+rand()*.65))
        }
        if(i===0&&j>=0){
          const sz=z+32,side=rand()<.5?-1:1
          if(j%3===2)objects.push(object(seed,`${id}:p`,rand()<.48?'fuel':'repair',roadX(seed,sz)+side*(rand()<.2?9:2),sz))
          if(j%2===1&&Math.abs((sz+375)%750-375)>30)objects.push(object(seed,`${id}:o`,rand()<.55?'wreck':'barrier',roadX(seed,sz)+side*6,sz,side*.18))
        }
        tile={chunk:{id,origin:{x,y:0,z},sizeM:64,samplesPerSide:9,heights,biome,road},objects};cache.set(id,tile)
      }
      active.add(id);chunks.push(tile.chunk);scenery.push(...tile.objects)
    }
    for(const id of cache.keys())if(!active.has(id))cache.delete(id)
  }
  return {update,progress,get chunks(){return chunks},get scenery(){return scenery}}
}
export function stationAt(seed:number,z:number,id:string){return object(seed,id,'station',roadX(seed,z)+10,z)}
export function upcomingStation(seed:number,z:number){const next=Math.max(750,Math.ceil((z-16)/750)*750);return stationAt(seed,next,'bay:'+next)}
export function emergencyStation(seed:number,p:Vec3,campaign:boolean,stage:number,used:Set<string>){
  const existing=upcomingStation(seed,p.z)
  if(!used.has(existing.id)&&distance(existing.pose.position,p)>100&&distance(existing.pose.position,p)<155&&(!campaign||existing.pose.position.z<finishM-25))return existing
  return stationAt(seed,campaign?Math.min(finishM-20,p.z+116):p.z+116,`emergency:${stage}`)
}
