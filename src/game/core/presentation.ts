import type {Pose} from '../contracts'
import type {Run} from './run'

const turn=2*Math.PI
const lerp=(from:number,to:number,alpha:number)=>from+(to-from)*alpha
const copyPose=(pose:Pose):Pose=>({...pose,position:{...pose.position}})

function lerpAngle(from:number,to:number,alpha:number){
  let delta=(to-from)%turn
  if(delta>Math.PI)delta-=turn
  if(delta< -Math.PI)delta+=turn
  return from+delta*alpha
}

export function presentPose(current:Pose,previous:Pose|undefined,alpha:number):Pose{
  if(!previous||alpha>=1)return copyPose(current)
  const from=previous.position,to=current.position
  return {
    position:{x:lerp(from.x,to.x,alpha),y:lerp(from.y,to.y,alpha),z:lerp(from.z,to.z,alpha)},
    yaw:lerpAngle(previous.yaw,current.yaw,alpha),
    roll:lerpAngle(previous.roll,current.roll,alpha),
    pitch:lerpAngle(previous.pitch,current.pitch,alpha)
  }
}

export function capturePoses(run:Run){
  const enemies=new Map<string,Pose>()
  for(const [id,enemy] of run.mobs.active)enemies.set(id,copyPose(enemy.view.pose))
  return {truck:copyPose(run.truck.pose),enemies}
}
