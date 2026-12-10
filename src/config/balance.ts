import type {PartId, PerkOffer} from '../game/contracts'

export const parts: Record<PartId, [string,number,number,string]> = {
  chassis:['Reinforced chassis',100,20,' extra durability'], armor:['Armor plating',150,5,'% damage reduction'], tank:['Fuel tank',100,15,' extra fuel'], engine:['Engine',120,8,'% extra power'], tires:['Tires',80,10,'% terrain penalty reduction'], suspension:['Suspension',100,10,'% impact slowdown reduction'], bumper:['Reinforced bumper',120,20,'% extra impact damage'], efficiency:['Fuel efficiency',150,5,'% fuel savings']
}
export const partIds = Object.keys(parts) as PartId[]
type Card = [string, PerkOffer['category'], string, number[]]
export const cards: Record<string,Card> = {
  shield:['Energy Shield','tank',' shield capacity',[15,25,40,60,85]], vampire:['Vampiric Engine','tank','% damage restored',[1,1.5,2,3,4]], reactive:['Reactive Plating','tank','% avoidance',[5,10,15,20,25]], kinetic:['Kinetic Conversion','tank',' durability / 100 m',[1,2,3,4,6]], retribution:['Retribution','tank','% contact retaliation',[100,150,225,300,400]],
  flame:['Flamethrower','area',' forward DPS',[48,80,120,180,260]], shock:['Shockwave','area',' radial damage',[100,160,240,340,480]], trail:['Burning Trail','area',' trail DPS',[32,56,88,128,192]], chain:['Chain Lightning','area',' lightning targets',[2,3,4,6,8]], infection:['Volatile Infection','area','% burst chance',[10,15,20,30,45]],
  gun:['Machine Gun','dps',' nearest-target DPS',[60,100,152,220,320]], drone:['Hunter Drone','dps',' drone DPS',[32,60,96,144,208]], lock:['Target Lock','dps','% sustained bonus',[20,35,50,75,100]], critical:['Critical System','dps','% critical chance',[5,10,15,25,35]], execute:['Execution Protocol','dps','% execution threshold',[5,8,12,16,20]],
  magnet:['Magnetic Collector','utility',' m pickup reach',[3,5,7,10,14]], recycler:['Fuel Recycler','utility',' fuel / 10 kills',[1,2,3,4,5]], salvage:['Salvage Expert','utility','% extra scrap',[10,20,30,45,60]], recovery:['Efficient Recovery','utility','% extra pickup restoration',[15,30,45,60,80]], reserve:['Emergency Reserve','utility','% durability on lethal hit',[10,15,20,30,40]]
}
export const enemyStats = {walker:{hp:30,contact:3,scrap:5,xp:1},runner:{hp:45,contact:8,scrap:12,xp:2},brute:{hp:180,contact:25,scrap:40,xp:5}}
export const population = [20,32,46,60,74,88,100]
export const spawnsPerBucket = [[1,2],[2,4],[3,6],[4,8],[6,10],[7,13],[9,15]] as const
export const runnerShare = [0,.15,.25,.30,.35,.35,.35]
export const bruteShare = [0,0,.05,.10,.15,.20,.25]
