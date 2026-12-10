import {expect,test} from 'vitest'
import {enemyStats} from '../src/config/balance'
import type {GameEvent,Vec3} from '../src/game/contracts'
import {rewards} from '../src/game/core/combat'
import {newRun} from '../src/game/core/run'
import type {Enemy} from '../src/game/enemies'
import {freshSave} from '../src/game/persistence'
import {height,object} from '../src/game/world'

function scenario(perks:Record<string,number>,roll=.99){
  const save=freshSave(),run=newRun(9,save),events:GameEvent[]=[]
  run.perks=perks;run.combatRandom=()=>roll
  run.truck.pose.position={x:32,y:2,z:20};run.truck.pose.yaw=Math.PI/2
  run.mobs.active.clear()
  run.land.scenery.splice(0,run.land.scenery.length)
  const addEnemy=(id:string,kind:Enemy['kind'],x:number,z=20)=>{
    const hp=enemyStats[kind].hp
    const enemy:Enemy={kind,hp,max:hp,touch:false,contactTime:0,clock:0,view:object(run.seed,id,kind,x,z)}
    run.mobs.active.set(id,enemy)
    return enemy
  }
  const pulse=()=>rewards(run,save,.25,event=>events.push(event))
  const cues=(perkId:string)=>events.filter(event=>event.kind==='perkFx'&&event.perkId===perkId)
  return {save,run,events,addEnemy,pulse,cues}
}

function expectPoint(actual:Vec3|undefined,expected:Vec3){
  expect(actual?.x).toBeCloseTo(expected.x,10)
  expect(actual?.y).toBeCloseTo(expected.y,10)
  expect(actual?.z).toBeCloseTo(expected.z,10)
}

test('critical text is emitted once for a successful roll and not at the chance threshold',()=>{
  for(const [roll,critical,damage] of [[.049,true,30],[.05,false,15]] as const){
    const {run,events,addEnemy,pulse,cues}=scenario({gun:1,critical:1},roll)
    const enemy=addEnemy('target','runner',40)
    pulse()
    expect(enemy.hp).toBe(45-damage)
    expect(run.dealt).toBe(damage)
    expect(cues('gun').map(event=>event.critical)).toEqual([critical])
    expect(cues('critical-hit').map(({critical,at,strength})=>({critical,at,strength}))).toEqual(critical
      ?[{critical:true,at:enemy.view.pose.position,strength:damage}]:[])
    expect(events.filter(event=>event.kind==='kill')).toHaveLength(0)
  }
})

test('lethal critical text is emitted once without changing capped damage or kill rewards',()=>{
  const {save,run,events,addEnemy,pulse,cues}=scenario({gun:1,critical:1,salvage:1},0)
  const enemy=addEnemy('target','runner',40)
  enemy.hp=27
  pulse();pulse()
  expect(enemy.hp).toBe(0)
  expect(run.dealt).toBe(27)
  expect(run.kills.runner).toBe(1)
  expect(save.lifetimeKills).toBe(1)
  expect(save.scrap).toBe(13)
  expect(run.earned).toBe(13)
  expect(run.xp).toBe(2)
  expect(events.filter(event=>event.kind==='kill')).toHaveLength(1)
  expect(cues('gun').map(event=>event.critical)).toEqual([true])
  expect(cues('critical-hit').map(({critical,at,strength})=>({critical,at,strength})))
    .toEqual([{critical:true,at:enemy.view.pose.position,strength:27}])
})

test('an execution with no critical chance does not produce critical text',()=>{
  const {run,events,addEnemy,pulse,cues}=scenario({gun:1,execute:1},0)
  const enemy=addEnemy('target','runner',40)
  enemy.hp=17
  pulse()
  expect(enemy.hp).toBe(0)
  expect(run.dealt).toBe(17)
  expect(events.filter(event=>event.kind==='kill')).toHaveLength(1)
  expect(cues('gun').map(event=>event.critical)).toEqual([false])
  expect(cues('critical-hit')).toHaveLength(0)
})

test('gun, drone and flame use distinct truck mounts and chain jumps between targets',()=>{
  const {run,addEnemy,pulse,cues}=scenario({gun:1,drone:1,flame:1,chain:1})
  const first=addEnemy('ahead','brute',40),second=addEnemy('behind','brute',22)
  run.combatTime=2.75
  pulse()
  const firstHit={x:40,y:.8,z:20},secondHit={x:22,y:.8,z:20}
  for(const [id,mount] of [
    ['gun',{x:32.75,y:4.4,z:20}],
    ['drone',{x:31.6,y:5.8,z:18.2}],
    ['flame',{x:34.4,y:3.25,z:20}],
  ] as const){
    const shots=cues(id)
    expect(shots).toHaveLength(1)
    expect(shots[0]?.attack?.targetId).toBe(first.view.id)
    expectPoint(shots[0]?.attack?.from,mount)
    expectPoint(shots[0]?.attack?.to,firstHit)
  }
  const chain=cues('chain').map(event=>event.attack)
  expect(chain.map(link=>link?.targetId)).toEqual([first.view.id,second.view.id])
  expectPoint(chain[0]?.from,{x:32,y:3.5,z:20})
  expectPoint(chain[0]?.to,firstHit)
  expect(chain[1]?.from).toEqual(chain[0]?.to)
  expectPoint(chain[1]?.to,secondHit)
  expect(first.hp).toBe(73)
  expect(second.hp).toBe(108)
  expect(run.dealt).toBe(179)
})

test('shock emits one truck-centered wave per shock pulse while damaging only enemies in range',()=>{
  const {save,run,events,addEnemy,pulse,cues}=scenario({shock:1})
  const survivor=addEnemy('survivor','brute',40)
  const killed=addEnemy('killed','runner',42)
  const outside=addEnemy('outside','brute',46)
  run.combatTime=4.5
  pulse()
  expect(cues('shock-wave')).toHaveLength(0)
  pulse()
  expect(cues('shock-wave')).toEqual([{kind:'perkFx',perkId:'shock-wave',at:{...run.truck.pose.position},strength:.5}])
  expect(cues('shock')).toHaveLength(0)
  expect(survivor.hp).toBe(80)
  expect(killed.hp).toBe(0)
  expect(outside.hp).toBe(180)
  expect(run.dealt).toBe(145)
  expect(run.kills.runner).toBe(1)
  expect(save.lifetimeKills).toBe(1)
  expect(save.scrap).toBe(12)
  expect(run.earned).toBe(12)
  expect(run.xp).toBe(2)
  expect(events.filter(event=>event.kind==='kill')).toHaveLength(1)
  pulse()
  expect(cues('shock-wave')).toHaveLength(1)
})

test('shock emits a wave even when no enemies are in range and none without the perk',()=>{
  for(const [perks,count] of [[{shock:1},1],[{},0]] as const){
    const {run,pulse,cues}=scenario({...perks})
    run.combatTime=4.75
    pulse()
    expect(cues('shock-wave')).toHaveLength(count)
    expect(cues('shock')).toHaveLength(0)
  }
})

test('burning trail emits two terrain-aligned rear-wheel cues without moving its damage radius',()=>{
  const {run,addEnemy,pulse,cues}=scenario({trail:1})
  run.truck.pose.position={x:60,y:5,z:20}
  const enemy=addEnemy('ahead','runner',62.75)
  pulse()
  const ground=cues('trail-ground')
  expect(ground).toHaveLength(1)
  const wheels=ground[0]?.wheels
  expect(wheels).toHaveLength(2)
  expectPoint(wheels?.[0],{x:58.48,y:height(run.seed,58.48,21.04),z:21.04})
  expectPoint(wheels?.[1],{x:58.48,y:height(run.seed,58.48,18.96),z:18.96})
  expect(enemy.hp).toBe(37)
  expect(run.dealt).toBe(8)
})
