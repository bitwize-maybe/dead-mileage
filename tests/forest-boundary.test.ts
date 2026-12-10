import {expect,test} from 'vitest'
import {contacts} from '../src/game/core/combat'
import {newRun} from '../src/game/core/run'
import {freshSave} from '../src/game/persistence'
import {drive,enforceForestBoundary,makeTruck} from '../src/game/vehicle'
import {forestDriveLimit,roadX,world} from '../src/game/world'

const seed=91,dt=1/60
const throttle={throttle:1,brake:0,steer:0,handbrake:false}
const reverse={...throttle,throttle:0,brake:1}

test('the forest stops the rotated truck footprint before its center reaches the boundary',()=>{
  const truck=makeTruck(seed),p=truck.pose.position,center=roadX(seed,p.z)
  for(const side of [-1,1]){
    const offset=forestDriveLimit-2
    p.x=center+side*offset
    truck.pose.yaw=0
    enforceForestBoundary(truck,seed)
    expect(Math.abs(p.x-center)).toBeCloseTo(offset)

    truck.pose.yaw=Math.PI/4
    truck.velocity={x:side*5,y:0,z:4}
    enforceForestBoundary(truck,seed)
    expect(Math.abs(p.x-center)).toBeLessThan(offset)
    expect(truck.velocity.x).toBe(0)
    expect(truck.velocity.z).toBe(4)
  }
})

test('driving into the forest stops both forward and reverse travel but allows retreat',()=>{
  const parts=freshSave().parts
  for(const [outward,inward,side] of [[throttle,reverse,1],[reverse,throttle,-1]] as const){
    const truck=makeTruck(seed),p=truck.pose.position,center=roadX(seed,p.z)
    truck.pose.yaw=Math.PI/2
    p.x=center+side*(forestDriveLimit-4)
    for(let i=0;i<120;i++){
      drive(truck,seed,parts,outward,false,dt)
      expect(side*(p.x-center)).toBeLessThan(forestDriveLimit-2)
    }
    const blockedAt=side*(p.x-center)
    expect(blockedAt).toBeGreaterThan(forestDriveLimit-4)
    expect(truck.velocity.x).toBe(0)
    for(let i=0;i<180;i++)drive(truck,seed,parts,inward,false,dt)
    expect(side*(p.x-center)).toBeLessThan(blockedAt-4)
  }
})

test('seeded roadside obstacles and dense forest regenerate after leaving the area',()=>{
  const z=320,p={x:roadX(seed,z),y:0,z}
  const land=world(seed)
  land.update(p)
  const original=land.scenery
  land.update({...p,z:z+1024})
  land.update(p)
  expect(land.scenery).toEqual(original)

  const sameSeed=world(seed),otherSeed=world(seed+1)
  sameSeed.update(p);otherSeed.update(p)
  expect(sameSeed.scenery).toEqual(original)
  expect(otherSeed.scenery).not.toEqual(original)

  const strip=original.filter(o=>Math.abs(o.pose.position.z-z)<64)
  const offset=(o:typeof strip[number])=>o.pose.position.x-roadX(seed,o.pose.position.z)
  for(const side of [-1,1]){
    expect(strip.filter(o=>o.kind==='tree'&&side*offset(o)>forestDriveLimit&&side*offset(o)<forestDriveLimit+16).length).toBeGreaterThan(24)
    expect(strip.filter(o=>(o.kind==='tree'||o.kind==='building')&&side*offset(o)>7&&side*offset(o)<forestDriveLimit).length).toBeGreaterThan(3)
  }
  expect(strip.filter(o=>o.kind==='wreck'||o.kind==='barrier').length).toBeGreaterThan(2)
})

test('the generated obstacles leave a passable corridor through varied road segments',()=>{
  for(const seed of [1,91]){
    const save=freshSave(),run=newRun(seed,save)
    run.mobs.active.clear()
    for(const start of [0,256,690,1950,4880])for(let z=start;z<start+128;z+=.5){
      const x=roadX(seed,z)
      run.land.update({x,y:0,z})
      for(const offset of [-1,0,1]){
        const p={x:x+offset,y:0,z}
        run.truck.pose.position={...p}
        contacts(run,save,()=>{},dt)
        expect(run.truck.pose.position).toEqual(p)
      }
    }
  }
})
