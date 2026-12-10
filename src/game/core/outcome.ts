import type {GameEvent,SaveV1,Vec3} from '../contracts'
import {finishM,roadX} from '../world'
import {contacts,settleImpacts} from './combat'
import {value} from '../progression'
import {maxHull} from '../vehicle'
import type {Run} from './run'

export function roadOutcome(r:Run,priorZ:number){
  if(r.durability<=0)return 'defeat'
  const p=r.truck.pose.position
  if(r.mode==='campaign'&&priorZ<finishM&&p.z>=finishM&&Math.abs(p.x-roadX(r.seed,finishM))<=7)return 'victory'
  if(r.fuel<=0)return 'autoTravel'
  return 'driving'
}

const progressCorridorHalfWidth=12

function creditRoute(intervals:Run['creditedRoute'],start:number,end:number){
  if(end<=start)return 0
  let first=0,last=intervals.length
  while(first<last){
    const mid=Math.floor((first+last)/2)
    if(intervals[mid][1]<start)first=mid+1
    else last=mid
  }
  let credit=end-start,mergedStart=start,mergedEnd=end,i=first
  for(;i<intervals.length&&intervals[i][0]<=end;i++){
    const [left,right]=intervals[i]
    credit-=Math.max(0,Math.min(end,right)-Math.max(start,left))
    mergedStart=Math.min(mergedStart,left);mergedEnd=Math.max(mergedEnd,right)
  }
  intervals.splice(first,i-first,[mergedStart,mergedEnd])
  return Math.max(0,credit)
}

export function settleRoadStep(r:Run,save:SaveV1,prior:Vec3,emit:(event:GameEvent)=>void,dt:number){
  const hits=contacts(r,save,emit,dt,prior),outcome=roadOutcome(r,prior.z),before=r.distanceM
  const p=r.truck.pose.position,previous=r.land.progress(prior.z),current=r.land.progress(p.z)
  const inside=(position:Vec3)=>Math.abs(position.x-roadX(r.seed,position.z))<=progressCorridorHalfWidth
  if(outcome==='victory'){
    r.distanceM=finishM
    creditRoute(r.creditedRoute,0,r.land.progress(finishM))
  }
  else if(inside(prior)&&inside(p)){
    const credit=creditRoute(r.creditedRoute,previous,current)
    r.distanceM=Math.min(r.mode==='campaign'?finishM-1:Infinity,r.distanceM+credit)
  }
  settleImpacts(r,save,hits,emit,outcome==='driving')
  if(outcome==='driving'||outcome==='autoTravel'){
    r.durability=Math.min(maxHull(save.parts),r.durability+(Math.floor(r.distanceM/100)-Math.floor(before/100))*value(r.perks,'kinetic'))
  }
  return outcome
}
