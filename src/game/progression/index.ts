import {cards,parts,partIds} from '../../config/balance'
import type {PartQuote,PerkOffer,SaveV1} from '../contracts'

export function randomStream(seed:number) {
  let state = seed|0
  return () => {
    state = (state + 0x6d2b79f5)|0
    let n = Math.imul(state ^ state>>>15,1|state)
    n ^= n + Math.imul(n ^ n>>>7,61|n)
    return ((n ^ n>>>14)>>>0)/4294967296
  }
}
export function shop(levels:SaveV1['parts']):PartQuote[] {
  return partIds.map(id=>{
    const [name,base,increment,unit]=parts[id], level=levels[id]
    return {id,name,level,maxLevel:5,cost:level<5?Math.round(base*1.6**level):null,currentEffect:level*increment+unit,nextEffect:level<5?(level+1)*increment+unit:null}
  })
}
export const value=(levels:Record<string,number>,id:string)=>cards[id]?.[3][(levels[id]??0)-1]??0
const eligible=(levels:Record<string,number>)=>Object.keys(cards).filter(id=>(levels[id]??0)<5)
export const canReroll=(levels:Record<string,number>,previous:readonly PerkOffer[])=>eligible(levels).some(id=>!previous.some(card=>card.id===id))
export function draw(levels:Record<string,number>, last:string, random:()=>number, previous:readonly PerkOffer[]=[]):PerkOffer[] {
  const pool=eligible(levels)
  const isNew=(id:string)=>!previous.some(card=>card.id===id)
  const requireNew=previous.length>0&&pool.some(isNew)
  const totals:Record<string,number>={tank:0,area:0,dps:0,utility:0}
  for(const [id,n] of Object.entries(levels)) totals[cards[id][1]]+=n
  const leaders=Object.keys(totals).filter(k=>totals[k]===Math.max(...Object.values(totals)))
  const result:PerkOffer[]=[]
  while(pool.length && result.length<3){
    const owned=pool.filter(id=>levels[id])
    let choices=!result.length&&owned.length?owned:pool
    if(requireNew&&result.length===2&&!result.some(card=>isNew(card.id)))choices=choices.filter(isNew)
    const weight=(id:string)=>(levels[id]?3:1)*(id===last?1.5:1)*(leaders.length===1&&leaders[0]===cards[id][1]?1.25:1)
    let roll=random()*choices.reduce((n,id)=>n+weight(id),0)
    const id=choices.find(id=>(roll-=weight(id))<0)??choices[choices.length-1]
    pool.splice(pool.indexOf(id),1)
    const [name,category,unit,values]=cards[id],level=levels[id]??0
    result.push({id,name,category,level,nextLevel:level+1,currentEffect:value(levels,id)+unit,nextEffect:values[level]+unit})
  }
  return result
}
