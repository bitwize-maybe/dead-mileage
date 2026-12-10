import type {SaveV1,Vec3,WorldObject} from '../contracts'
import {enemies} from '../enemies'
import {makeTruck,maxFuel,maxHull} from '../vehicle'
import {randomStream} from '../progression'
import {world} from '../world'
import {createRemains} from './remains'

export function newRun(seed:number,save:SaveV1){
  const truck=makeTruck(seed,save.version===2?save.selectedVehicleId:'pickup'),land=world(seed),mobs=enemies(seed)
  land.update(truck.pose.position);mobs.update(truck.pose.position,0,0)
  return {seed,truck,land,mobs,remains:createRemains(seed,truck.pose),mode:'campaign' as 'campaign'|'endless',stage:0,wavesCompleted:0,creditsEarned:0,creditsAwarded:0,checkpointProgressM:0,lastRewardProgressM:0,distanceM:0,creditedRoute:[] as [start:number,end:number][],fuel:maxFuel(save.parts),durability:maxHull(save.parts),shield:0,xp:0,nextXp:10,kills:{walker:0,runner:0,brute:0},perks:{} as Record<string,number>,earned:0,dealt:0,taken:0,last:'',stageFuel:0,reserveUsed:false,combatTime:0,quiet:0,lastTarget:'',lockTime:0, trail:[] as {p:Vec3;expires:number}[],contacts:new Set<string>(),consumed:new Set<string>(),used:new Set<string>(),clearedBays:[] as Vec3[],bay:null as WorldObject|null,from:{...truck.pose.position},travel:0,repairApplied:0,rerolled:false,recordBefore:save.bestDistanceM,counted:false,low:false,cardRandom:randomStream(seed^90631),combatRandom:randomStream(seed^132459)}
}
export type Run=ReturnType<typeof newRun>
