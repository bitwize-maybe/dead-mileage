import {expect,test} from 'vitest'
import {contacts,settleImpacts} from '../src/game/core/combat'
import {newRun} from '../src/game/core/run'
import type {Enemy} from '../src/game/enemies'
import {freshSave} from '../src/game/persistence'
import {object} from '../src/game/world'

const silent=()=>{}
function scenario(x:number,z:number,speed:number,kind:Enemy['kind']='walker'){
  const save=freshSave(),run=newRun(9,save)
  const hp=kind==='brute'?180:30
  const enemy:Enemy={kind,max:hp,hp,touch:false,contactTime:0,clock:0,view:object(run.seed,'test:zombie',kind,x,z)}
  run.land.scenery.splice(0,run.land.scenery.length)
  run.mobs.active.clear();run.mobs.active.set(enemy.view.id,enemy)
  run.truck.pose.position={x:32,y:0,z:0};run.truck.speed=speed;run.truck.velocity.z=speed
  return {save,run,enemy}
}

test('zombie impact damage starts at the closing-speed threshold',()=>{
  for(const [speed,damage] of [[2.99,0],[3,6.3]] as const){
    const {save,run,enemy}=scenario(32,2.8,speed)
    const hits=contacts(run,save,silent,1/60)
    expect(hits).toHaveLength(1);expect(hits[0].e).toBe(enemy);expect(hits[0].n).toBeCloseTo(damage)
    settleImpacts(run,save,hits,silent,true)
    expect(enemy.hp).toBeCloseTo(30-damage)
  }
})

test('a zombie at the bumper edge is hit while one outside the corner is missed',()=>{
  const inside=scenario(33.6,2.8,20)
  const hits=contacts(inside.run,inside.save,silent,1/60)
  expect(hits).toHaveLength(1);expect(hits[0].n).toBeGreaterThan(0)
  const outside=scenario(33.7,2.9,20)
  expect(contacts(outside.run,outside.save,silent,1/60)).toHaveLength(0)
})

test('a surviving zombie is pushed and slows the vehicle without repeated collision damage',()=>{
  const {save,run,enemy}=scenario(32,2.8,10,'brute')
  const hits=contacts(run,save,silent,1/60)
  expect(hits).toHaveLength(1);expect(hits[0].n).toBeCloseTo(21)
  settleImpacts(run,save,hits,silent,true)
  expect(run.truck.speed).toBeLessThan(10);expect(run.truck.velocity.z).toBeLessThan(10)
  expect(enemy.hp).toBeCloseTo(159);expect(enemy.push?.z).toBeGreaterThan(0)
  const z=enemy.view.pose.position.z
  run.mobs.update(run.truck.pose.position,0,.1)
  expect(enemy.view.pose.position.z).toBeGreaterThan(z)
  expect(contacts(run,save,silent,1/60)).toHaveLength(0)
  expect(enemy.hp).toBeCloseTo(159)
})

test('a solid barrier stops the zombie sweep at the resolved truck position',()=>{
  const prior={x:32,y:0,z:4.8},dt=1/60
  const blocked=scenario(32,9,10),open=scenario(32,9,10)
  for(const {run} of [blocked,open])run.truck.pose.position.z=6.5
  blocked.run.land.scenery.push(object(blocked.run.seed,'test:barrier','barrier',32,8))
  const before={...blocked.enemy.view.pose.position}

  const hits=contacts(blocked.run,blocked.save,silent,dt,prior)
  settleImpacts(blocked.run,blocked.save,hits,silent,true)
  expect(blocked.run.truck.pose.position.z).toBeLessThan(6.5)
  expect(blocked.run.durability).toBe(90)
  expect(hits).toHaveLength(0)
  expect(blocked.enemy.hp).toBe(blocked.enemy.max)
  expect(blocked.enemy.view.pose.position).toEqual(before)
  expect(blocked.enemy.push).toBeUndefined()

  const openHits=contacts(open.run,open.save,silent,dt,prior)
  settleImpacts(open.run,open.save,openHits,silent,true)
  expect(open.enemy.hp).toBeLessThan(open.enemy.max)
  expect(open.enemy.push?.z).toBeGreaterThan(0)
})

test('duplicate lethal impacts award one kill and do not push the dead zombie',()=>{
  const {save,run,enemy}=scenario(32,2.8,20)
  const events:string[]=[],hits=contacts(run,save,event=>events.push(event.kind),1/60)
  expect(hits).toHaveLength(1)
  settleImpacts(run,save,[...hits,...hits],event=>events.push(event.kind),true)
  expect(enemy.hp).toBe(0);expect(enemy.push).toBeUndefined();expect(run.mobs.active.has(enemy.view.id)).toBe(false)
  expect(run.kills.walker).toBe(1);expect(save.lifetimeKills).toBe(1);expect(save.scrap).toBe(5)
  expect(events.filter(kind=>kind==='kill')).toHaveLength(1)
})
