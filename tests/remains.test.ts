import {expect,test} from 'vitest'
import type {Enemy} from '../src/game/enemies'
import {settleImpacts} from '../src/game/core/combat'
import {createRemains} from '../src/game/core/remains'
import {newRun} from '../src/game/core/run'
import {settleRoadStep} from '../src/game/core/outcome'
import {freshSave} from '../src/game/persistence'
import {object} from '../src/game/world'

const position=(z:number)=>({x:32,y:0,z})
const pose=(z:number)=>({position:position(z),yaw:0,roll:0,pitch:0})
const velocity={x:0,z:10}
const silent=()=>{}

test('a lethal hit produces one pool and one set of parts and pays only once',()=>{
  const save=freshSave(),run=newRun(9,save),events:string[]=[]
  const enemy:Enemy={kind:'walker',max:30,hp:30,touch:false,contactTime:0,clock:0,view:object(run.seed,'test:remains','walker',32,0)}
  run.mobs.active.clear();run.mobs.active.set(enemy.view.id,enemy)
  const emit=(event:{kind:string})=>events.push(event.kind)
  settleImpacts(run,save,[{e:enemy,n:30},{e:enemy,n:30}],emit,true)
  settleImpacts(run,save,[{e:enemy,n:30}],emit,true)
  const view=run.remains.getView()
  expect(view.pools).toHaveLength(1);expect(view.parts).toHaveLength(3);expect(view.marks).toHaveLength(0)
  expect(view.pools[0].position).toEqual(position(0))
  expect(run.mobs.active.has(enemy.view.id)).toBe(false)
  expect(run.kills.walker).toBe(1);expect(save.lifetimeKills).toBe(1)
  expect(save.scrap).toBe(5);expect(run.earned).toBe(5);expect(run.xp).toBe(1)
  expect(events.filter(kind=>kind==='kill')).toHaveLength(1)
})

test('a kill does not apply its new remains to the movement that caused it',()=>{
  const save=freshSave(),run=newRun(9,save),factors:number[]=[]
  const enemy:Enemy={kind:'walker',max:30,hp:30,touch:false,contactTime:0,clock:0,view:object(run.seed,'test:step-kill','walker',32,0)}
  run.land.scenery.splice(0,run.land.scenery.length)
  run.mobs.active.clear();run.mobs.active.set(enemy.view.id,enemy)
  run.remains.reset(pose(-4))
  run.truck.pose=pose(2);run.truck.speed=20;run.truck.velocity.z=20
  const priorRemains=run.remains.getView()
  settleRoadStep(run,save,position(-4),silent,1/60)
  expect(enemy.hp).toBe(0)
  expect(run.remains.getView().pools).toHaveLength(1)
  expect(run.remains.getView().parts).toHaveLength(3)
  const speed=run.truck.speed
  run.remains.update(run.truck.pose,run.truck.velocity,run.truck.speed,factor=>factors.push(factor),priorRemains)
  expect(factors).toHaveLength(0)
  expect(run.truck.speed).toBe(speed)
  expect(run.remains.getView().marks).toHaveLength(0)
  run.truck.pose=pose(0)
  run.remains.update(run.truck.pose,run.truck.velocity,run.truck.speed,factor=>factors.push(factor))
  expect(factors.length).toBeGreaterThan(0)
  expect(run.remains.getView().marks.length).toBeGreaterThan(0)
})

test('the head spawns at negative local Z relative to the body',()=>{
  const remains=createRemains(9)
  remains.spawn(position(0),'walker')
  const {parts}=remains.getView()
  const body=parts.find(part=>part.kind==='body')
  const head=parts.find(part=>part.kind==='head')
  if(!body||!head)throw new Error('Expected both body and head remains')
  const dx=head.position.x-body.position.x,dz=head.position.z-body.position.z
  const localZ=dx*Math.sin(body.yaw)+dz*Math.cos(body.yaw)
  expect(localZ).toBeLessThan(0)
})

test('remains and tire marks stay within their respective caps',()=>{
  const remains=createRemains(9)
  for(let i=0;i<200;i++)remains.spawn(position(0),'brute')
  expect(remains.getView().pools).toHaveLength(128)
  expect(remains.getView().parts).toHaveLength(256)
  remains.update(pose(0),velocity,10,silent)
  for(let i=0;i<400;i++)remains.update(pose(i%2?0:4),velocity,10,silent)
  expect(remains.getView().marks).toHaveLength(512)
})

test('blood contact leaves tire marks only after the truck moves',()=>{
  const remains=createRemains(9)
  remains.spawn(position(0),'walker')
  remains.update(pose(0),velocity,10,silent)
  remains.update(pose(0),velocity,10,silent)
  expect(remains.getView().marks).toHaveLength(0)
  remains.update(pose(2),velocity,10,silent)
  expect(remains.getView().marks.length).toBeGreaterThan(0)
  const count=remains.getView().marks.length
  remains.update(pose(2),velocity,10,silent)
  expect(remains.getView().marks).toHaveLength(count)
})

test('blood pickup and subsequent marks are independent for each tire',()=>{
  for(const [side,x] of [[0,30.96],[1,33.04]] as const){
    const remains=createRemains(9)
    remains.spawn({x,y:0,z:0},'walker')
    remains.update(pose(0),velocity,10,silent)
    remains.update(pose(4),velocity,10,silent)
    const marks=remains.getView().marks
    expect(marks.length).toBeGreaterThan(0)
    expect(marks.every(mark=>mark.id.endsWith(`:${side}`))).toBe(true)
    remains.update(pose(8),velocity,10,silent)
    expect(remains.getView().marks.length).toBeGreaterThan(marks.length)
    expect(remains.getView().marks.every(mark=>mark.id.endsWith(`:${side}`))).toBe(true)
  }
})

function bodyOnly(remains:ReturnType<typeof createRemains>){
  const view=remains.getView()
  const body=view.parts.find(part=>part.kind==='body')
  if(!body)throw new Error('Expected body remains')
  return {...view,parts:[body]}
}

test('accelerating while overlapping debris slows once and a swept exit permits reentry',()=>{
  const remains=createRemains(9),factors:number[]=[]
  remains.spawn(position(0),'walker')
  const update=(z:number,speed:number)=>
    remains.update(pose(z),{x:0,z:speed},speed,factor=>factors.push(factor),bodyOnly(remains))
  update(-3,0)
  update(-2.95,2)
  expect(factors).toHaveLength(0)
  update(-2.8,10)
  expect(factors).toEqual([.9])
  update(-2.6,10)
  expect(factors).toEqual([.9])

  update(-8,-10)
  expect(factors).toEqual([.9])
  const reentryZ=bodyOnly(remains).parts[0].position.z
  expect(reentryZ).toBeGreaterThan(0)
  update(reentryZ,10)
  expect(factors).toEqual([.9,.9])
  update(reentryZ+.2,10)
  expect(factors).toEqual([.9,.9])
})

test('debris contact slows once until separation without damaging the truck',()=>{
  const save=freshSave(),run=newRun(9,save),remains=run.remains
  remains.spawn(position(0),'walker')
  remains.reset(pose(-8))
  const {truck}=run,durability=run.durability,taken=run.taken
  const slow=(factor:number)=>{truck.speed*=factor;truck.velocity.z*=factor}
  const update=(z:number)=>remains.update(pose(z),truck.velocity,truck.speed,slow,bodyOnly(remains))
  truck.speed=truck.velocity.z=10
  update(0)
  const speed=truck.speed
  expect(speed).toBeCloseTo(9);expect(truck.velocity.z).toBeCloseTo(speed)
  update(.2)
  expect(truck.speed).toBe(speed)
  expect(run.durability).toBe(durability);expect(run.taken).toBe(taken)

  truck.speed=truck.velocity.z=-speed
  update(-5)
  expect(truck.speed).toBe(-speed)
  const reentryZ=bodyOnly(remains).parts[0].position.z
  expect(reentryZ).toBeGreaterThan(0)
  truck.speed=truck.velocity.z=speed
  update(reentryZ)
  const reentrySpeed=truck.speed
  expect(reentrySpeed).toBeCloseTo(speed*.9);expect(truck.velocity.z).toBeCloseTo(reentrySpeed)
  update(reentryZ+.2)
  expect(truck.speed).toBe(reentrySpeed)
  expect(run.durability).toBe(durability);expect(run.taken).toBe(taken)
})

test('generation and distance pruning are deterministic and do not restore discarded remains',()=>{
  const first=createRemains(42),second=createRemains(42)
  for(const remains of [first,second]){
    remains.spawn(position(0),'walker');remains.spawn(position(30),'brute')
    remains.update(pose(0),velocity,10,silent);remains.update(pose(2),velocity,10,silent)
  }
  expect(first.getView()).toEqual(second.getView())
  for(const remains of [first,second])remains.prune(position(220))
  expect(first.getView()).toEqual(second.getView())
  expect(first.getView().pools.map(pool=>pool.id)).toEqual(['pool:1'])
  expect(first.getView().marks).toHaveLength(0)
  first.prune(position(0))
  expect(first.getView().pools.map(pool=>pool.id)).toEqual(['pool:1'])
})

test('teleport and explicit reset clear the active blood trail without drawing a bridge',()=>{
  const remains=createRemains(9)
  remains.spawn(position(0),'walker')
  remains.update(pose(0),velocity,10,silent);remains.update(pose(2),velocity,10,silent)
  const initial=remains.getView().marks.length
  expect(initial).toBeGreaterThan(0)
  remains.update(pose(30),velocity,10,silent)
  remains.update(pose(32),velocity,10,silent)
  expect(remains.getView().marks).toHaveLength(initial)
  remains.update(pose(0),velocity,10,silent);remains.update(pose(2),velocity,10,silent)
  const beforeReset=remains.getView().marks.length
  remains.reset()
  remains.update(pose(8),velocity,10,silent);remains.update(pose(10),velocity,10,silent)
  expect(remains.getView().marks).toHaveLength(beforeReset)
})
