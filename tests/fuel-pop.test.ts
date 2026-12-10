import {expect,test} from 'vitest'
import {createRemains} from '../src/game/core/remains'
import {newRun} from '../src/game/core/run'
import {freshSave} from '../src/game/persistence'
import {randomStream} from '../src/game/progression'
import {pose,world} from '../src/game/world'

const position=(z:number)=>({x:32,y:0,z})
const silent=()=>{}

test('fuel placement is deterministic, adds 75% expected fuel, and preserves original repairs',()=>{
  let baseFuel=0,bonusFuel=0,repairs=0
  for(let seed=1;seed<=96;seed++){
    const first=world(seed),second=world(seed)
    for(let j=2;j<32;j+=3){
      const z=j*64+32
      first.update(position(z));second.update(position(z))
      const pickups=first.scenery.filter(item=>item.id===`0:${j}:p`||item.id===`0:${j-1}:bonusFuel`)
      expect(pickups).toEqual(second.scenery.filter(item=>item.id===`0:${j}:p`||item.id===`0:${j-1}:bonusFuel`))
      const random=randomStream((seed^Math.imul(j,19349663))^0x2d98c531)
      const side=random()<.5?-1:1,kind=random()<.48?'fuel':'repair'
      const nearStation=Math.abs(z-Math.max(750,Math.round(z/750)*750))<32
      const offset=random()<.2&&!(side>0&&nearStation)?9:2
      const original=pickups.find(item=>item.id===`0:${j}:p`)
      expect(original?.kind).toBe(kind)
      expect(original?.pose.position).toMatchObject({x:32+side*offset,z})
      expect(original?.pose.position.y).toBeCloseTo(0)
      if(kind==='fuel')baseFuel++;else repairs++
      if(pickups.some(item=>item.id===`0:${j-1}:bonusFuel`))bonusFuel++
    }
  }
  expect(repairs).toBeGreaterThan(0)
  expect(bonusFuel/baseFuel).toBeGreaterThan(.62)
  expect(bonusFuel/baseFuel).toBeLessThan(.88)
})

test.each(['body','head','limb'] as const)('contact drag pops a %s once at 75 metres without rewards',kind=>{
  const save=freshSave(),run=newRun(9,save),remains=run.remains
  remains.spawn(position(0),'walker')
  const initial=remains.getView().parts.find(part=>part.kind===kind)!
  const start=initial.position.z-3.5,x=initial.position.x
  remains.reset(pose(x,0,start))
  const rewards={kills:{...run.kills},lifetimeKills:save.lifetimeKills,scrap:save.scrap,earned:run.earned,xp:run.xp}
  const pops:ReturnType<typeof remains.update>=[]
  let lastZ=initial.position.z,popStep=0
  const update=(z:number)=>{
    const view=remains.getView()
    return remains.update(pose(x,0,z),{x:0,z:6},6,silent,{...view,parts:view.parts.filter(part=>part.id===initial.id)})
  }
  for(let step=1;step<=950;step++){
    const result=update(start+step*.1)
    pops.push(...result)
    const part=remains.getView().parts.find(item=>item.id===initial.id)
    if(part){
      lastZ=part.position.z
      if(lastZ-initial.position.z<74.8)expect(result).toEqual([])
    }else{
      expect(result).toHaveLength(1)
      popStep=step
      break
    }
  }
  expect(pops).toHaveLength(1)
  expect(lastZ-initial.position.z).toBeGreaterThan(74.7)
  expect(lastZ-initial.position.z).toBeLessThanOrEqual(75.1)
  expect(remains.getView().parts.some(part=>part.id===initial.id)).toBe(false)
  const pool=remains.getView().pools.find(item=>item.id===`pop:${initial.id}`)
  expect(pool).toBeDefined();expect(pool?.position).toEqual(pops[0]);expect(pool?.radius).toBe(.65)
  for(let step=1;step<=40;step++)expect(update(start+(popStep+step)*.1)).toEqual([])
  expect(remains.getView().pools.find(item=>item.id===pool?.id)).toEqual(pool)
  expect({kills:run.kills,lifetimeKills:save.lifetimeKills,scrap:save.scrap,earned:run.earned,xp:run.xp}).toEqual(rewards)
})

test('stationary contact and released sliding do not accumulate body drag',()=>{
  const remains=createRemains(9,pose(32,0,-3.3))
  remains.spawn(position(0),'walker')
  const bodyId=remains.getView().parts.find(part=>part.kind==='body')!.id
  expect(remains.update(pose(32,0,-2.3),{x:0,z:10},10,silent)).toEqual([])
  const before=remains.getView().parts.find(part=>part.id===bodyId)!.position.z
  for(let step=0;step<100;step++)expect(remains.update(pose(32,0,-2.3),{x:0,z:0},0,silent)).toEqual([])
  const after=remains.getView().parts.find(part=>part.id===bodyId)!.position.z
  expect(after).toBeGreaterThan(before)
  expect(remains.getView().parts.some(part=>part.id===bodyId)).toBe(true)
  expect(remains.getView().pools.some(pool=>pool.id===`pop:${bodyId}`)).toBe(false)

  const released=createRemains(9,pose(32,0,-3.3))
  released.spawn(position(0),'walker')
  const releasedId=released.getView().parts.find(part=>part.kind==='body')!.id
  expect(released.update(pose(32,0,-2.3),{x:0,z:10},10,silent)).toEqual([])
  const releasePosition=released.getView().parts.find(part=>part.id===releasedId)!.position.z
  expect(released.update(pose(32,0,-9),{x:0,z:-10},-10,silent)).toEqual([])
  expect(released.getView().parts.find(part=>part.id===releasedId)!.position.z).toBeGreaterThan(releasePosition)
  for(let step=0;step<100;step++)expect(released.update(pose(32,0,-9-step*.02),{x:0,z:-1.2},-1.2,silent)).toEqual([])
  expect(released.getView().parts.some(part=>part.id===releasedId)).toBe(true)
  expect(released.getView().pools.some(pool=>pool.id===`pop:${releasedId}`)).toBe(false)
})
