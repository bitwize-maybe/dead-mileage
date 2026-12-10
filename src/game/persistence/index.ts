import {partIds} from '../../config/balance'
import {vehicleIds} from '../../config/fleet'
import type {LegacySaveV1,SavePort,SaveV2,UiSnapshot,VehicleId} from '../contracts'

export const freshSave=():SaveV2=>({version:2,scrap:0,parts:{chassis:0,armor:0,tank:0,engine:0,tires:0,suspension:0,bumper:0,efficiency:0},bestDistanceM:0,lifetimeKills:0,completedRuns:0,endlessUnlocked:false,preferences:{muted:false,reducedShake:false,autoAccelerate:false},credits:0,lifetimeWavesCompleted:0,ownedVehicleIds:['pickup'],selectedVehicleId:'pickup'})
export function load(port?:SavePort):{save:SaveV2;status:UiSnapshot['storage']} {
  const clean=freshSave()
  let raw:string|null
  try {raw=port?.read()??null} catch{return {save:clean,status:'unavailable'}}
  if(raw===null)return {save:clean,status:port?'ok':'unavailable'}
  try {
    const s=JSON.parse(raw) as LegacySaveV1|SaveV2
    const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
    if((s.version!==1&&s.version!==2)||!count(s.scrap)||!count(s.lifetimeKills)||!count(s.completedRuns)||!Number.isFinite(s.bestDistanceM)||s.bestDistanceM<0||typeof s.endlessUnlocked!=='boolean'||!partIds.every(id=>count(s.parts[id])&&s.parts[id]<=5)||!Object.keys(clean.preferences).every(k=>typeof s.preferences[k as keyof LegacySaveV1['preferences']]==='boolean'))throw Error()
    if(s.version===1){
      const save:SaveV2={...s,version:2,credits:0,lifetimeWavesCompleted:0,ownedVehicleIds:['pickup'],selectedVehicleId:'pickup'}
      try{port?.write(JSON.stringify(save))}catch{return {save,status:'unavailable'}}
      return {save,status:'ok'}
    }
    const validVehicle=(id:VehicleId)=>vehicleIds.includes(id)
    if(!count(s.credits)||!count(s.lifetimeWavesCompleted)||!Array.isArray(s.ownedVehicleIds)||!s.ownedVehicleIds.every(validVehicle)||new Set(s.ownedVehicleIds).size!==s.ownedVehicleIds.length||!s.ownedVehicleIds.includes('pickup')||!validVehicle(s.selectedVehicleId)||!s.ownedVehicleIds.includes(s.selectedVehicleId))throw Error()
    return {save:s,status:'ok'}
  }catch{return {save:clean,status:'invalid'}}
}
