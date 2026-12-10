import {fleet} from '../../config/fleet'
import type {DriveInput,SaveV1,VehicleId} from '../contracts'
import {forestDriveLimit,heading,height,pose,roadX} from '../world'

export const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
export const makeTruck=(seed:number,vehicleId:VehicleId='pickup')=>({vehicleId,pose:pose(roadX(seed,0),0,0),velocity:{x:0,y:0,z:0},speed:0,steer:0,grip:fleet[vehicleId].grip,load:0,stuck:0})
export type Truck=ReturnType<typeof makeTruck>
export const maxFuel=(p:SaveV1['parts'])=>100+15*p.tank
export const maxHull=(p:SaveV1['parts'])=>100+20*p.chassis
export function stop(t:Truck){t.speed=0;t.velocity={x:0,y:0,z:0};t.load=0;t.steer=0;t.pose.roll=0;t.pose.pitch=0}
export function recover(t:Truck,seed:number,z:number){stop(t);t.pose=pose(roadX(seed,z),0,z,heading(seed,z));t.stuck=0}
export function enforceForestBoundary(t:Truck,seed:number){
  const {position:p,yaw}=t.pose,center=roadX(seed,p.z)
  const extent=1.3*Math.abs(Math.cos(yaw))+2.55*Math.abs(Math.sin(yaw))
  const limit=forestDriveLimit-extent,offset=p.x-center
  if(Math.abs(offset)>=limit){
    p.x=center+clamp(offset,-limit,limit)
    if(t.velocity.x*offset>0)t.velocity.x=0
  }
  p.y=height(seed,p.x,p.z)
}
export function drive(t:Truck,seed:number,p:SaveV1['parts'],input:DriveInput,auto:boolean,dt:number){
  const pos=t.pose.position, offset=Math.abs(pos.x-roadX(seed,pos.z))
  const handling=fleet[t.vehicleId]
  const terrain=offset<7?0:offset<10?1:offset<24?2:3
  const speedScale=1-[0,.1,.2,.4][terrain]*(1-.1*p.tires),gripScale=1-[0,.15,.25,.45][terrain]*(1-.1*p.tires)
  const axis=(n:number,lo=0)=>Number.isFinite(n)?clamp(n,lo,1):0
  const brake=axis(input.brake),gas=auto&&brake===0?1:axis(input.throttle), power=1+.08*p.engine, prior=t.speed
  t.steer+=(axis(input.steer,-1)-t.steer)*Math.min(1,dt*7)
  const drag=gas>0||brake>0 ? .4 : Math.min(Math.abs(t.speed)/dt,1.9)
  t.speed+=dt*(gas*power*7*handling.acceleration-brake*(t.speed>0?16:4.5)-Math.sign(t.speed)*drag)
  t.speed=clamp(t.speed,-6.5,25*power*speedScale*handling.speed)
  if(input.handbrake)t.speed*=1-dt*.72
  t.pose.yaw+=dt*t.steer*Math.sign(t.speed)*Math.min(1,Math.abs(t.speed)/4)*(input.handbrake?2.45:1.55)/(1+Math.abs(t.speed)/42)
  t.grip+=((input.handbrake?.15:gripScale*handling.grip)-t.grip)*dt*3
  const traction=Math.min(1,dt*(1.9+t.grip*9)),vx=Math.sin(t.pose.yaw)*t.speed,vz=Math.cos(t.pose.yaw)*t.speed
  t.velocity.x+=(vx-t.velocity.x)*traction;t.velocity.z+=(vz-t.velocity.z)*traction
  pos.x+=dt*t.velocity.x;pos.z=Math.max(-20,pos.z+dt*t.velocity.z)
  enforceForestBoundary(t,seed)
  t.pose.roll+=(t.steer*t.speed*.006-t.pose.roll)*dt*5;t.pose.pitch+=((t.speed-prior)*-.4-t.pose.pitch)*dt*5
  t.load=gas;t.stuck=gas&&Math.hypot(t.velocity.x,t.velocity.z)<1?t.stuck+dt:0
  return dt*(.24+1.76*Math.min(1,Math.abs(t.speed)/20)+Math.max(0,t.speed-prior)*3+terrain*.1)*(1-.05*p.efficiency)
}
