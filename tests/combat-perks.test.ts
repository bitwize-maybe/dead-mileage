import {expect,test} from 'vitest'
import {enemyStats} from '../src/config/balance'
import type {GameEvent} from '../src/game/contracts'
import {rewards} from '../src/game/core/combat'
import {newRun} from '../src/game/core/run'
import type {Enemy} from '../src/game/enemies'
import {freshSave} from '../src/game/persistence'
import {object} from '../src/game/world'

function scenario(perks:Record<string,number>,kind:Enemy['kind']){
  const save=freshSave(),run=newRun(9,save),events:GameEvent[]=[]
  const hp=enemyStats[kind].hp
  const enemy:Enemy={kind,max:hp,hp,touch:false,contactTime:0,clock:0,view:object(run.seed,'test:target',kind,32,8)}
  run.perks=perks
  run.truck.pose.position={x:32,y:0,z:0};run.truck.pose.yaw=0
  run.mobs.active.clear();run.mobs.active.set(enemy.view.id,enemy)
  run.land.scenery.splice(0,run.land.scenery.length)
  const advance=(steps:number)=>{
    for(let i=0;i<steps;i++)rewards(run,save,1/60,event=>events.push(event))
  }
  return {save,run,enemy,events,advance}
}

test('a level-one gun kills a full-health walker on its second pulse and pays once',()=>{
  const {save,run,enemy,events,advance}=scenario({gun:1},'walker')
  const expectPayout=(kills:number,scrap:number,xp:number)=>{
    expect(run.kills.walker).toBe(kills);expect(save.lifetimeKills).toBe(kills)
    expect(save.scrap).toBe(scrap);expect(run.earned).toBe(scrap);expect(run.xp).toBe(xp)
    expect(events.filter(event=>event.kind==='kill')).toHaveLength(kills)
  }

  advance(14)
  expect(enemy.hp).toBe(30);expect(run.dealt).toBe(0);expectPayout(0,0,0)
  advance(15)
  expect(enemy.hp).toBe(15);expect(run.dealt).toBe(15);expectPayout(0,0,0)
  expect(run.mobs.active.get(enemy.view.id)).toBe(enemy)

  advance(2)
  expect(enemy.hp).toBe(0);expect(run.dealt).toBe(30);expectPayout(1,5,1)
  expect(run.mobs.active.has(enemy.view.id)).toBe(false)
  expect(events.filter(event=>event.perkId==='gun')).toHaveLength(2)

  advance(30)
  expect(run.dealt).toBe(30);expectPayout(1,5,1)
})

test('gun levels one through five deal their expected damage per pulse',()=>{
  for(const [level,damage] of [[1,15],[2,25],[3,38],[4,55],[5,80]]){
    const {run,enemy,advance}=scenario({gun:level},'brute')
    advance(16)
    expect(run.dealt).toBe(damage)
    expect(enemy.hp).toBe(enemy.max-damage)
  }
})

test('drone and flame attack independently of the gun on the same pulse',()=>{
  const cases=[
    [{drone:1},8,['drone']],
    [{flame:1},12,['flame']],
    [{gun:1,drone:1,flame:1},35,['drone','flame','gun']],
  ] as const
  for(const [perks,damage,attacks] of cases){
    const {run,enemy,events,advance}=scenario({...perks},'brute')
    advance(16)
    expect(run.dealt).toBe(damage)
    expect(enemy.hp).toBe(enemy.max-damage)
    expect(events.filter(event=>event.kind==='perkFx').map(event=>event.perkId).sort()).toEqual(attacks)
  }
})
