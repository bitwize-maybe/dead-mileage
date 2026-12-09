import {partIds} from '../../config/balance'
import type {SavePort, SaveV1, UiSnapshot} from '../contracts'

export const freshSave=():SaveV1=>({version:1,scrap:0,parts:{chassis:0,armor:0,tank:0,engine:0,tires:0,suspension:0,bumper:0,efficiency:0},bestDistanceM:0,lifetimeKills:0,completedRuns:0,endlessUnlocked:false,preferences:{muted:false,reducedShake:false,autoAccelerate:false}})
export function load(port?:SavePort):{save:SaveV1;status:UiSnapshot['storage']} {
  const clean=freshSave()
  let raw:string|null
  try {raw=port?.read()??null} catch{return {save:clean,status:'unavailable'}}
  if(raw===null)return {save:clean,status:port?'ok':'unavailable'}
  try {
    const s=JSON.parse(raw) as SaveV1
    const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
    if(s.version!==1||!count(s.scrap)||!count(s.lifetimeKills)||!count(s.completedRuns)||!Number.isFinite(s.bestDistanceM)||s.bestDistanceM<0||typeof s.endlessUnlocked!=='boolean'||!partIds.every(id=>count(s.parts[id])&&s.parts[id]<=5)||!Object.keys(clean.preferences).every(k=>typeof s.preferences[k as keyof SaveV1['preferences']]==='boolean'))throw Error()
    return {save:s,status:'ok'}
  }catch{return {save:clean,status:'invalid'}}
}
