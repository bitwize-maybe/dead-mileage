import {expect,test} from 'vitest'
import {createGame} from '../src/game/core'
import {presentPose} from '../src/game/core/presentation'
import {pose} from '../src/game/world'

const dt=1/60
const gas={throttle:1,brake:0,steer:0,handbrake:false}
const idle={...gas,throttle:0}

function start(){
  const game=createGame()
  game.dispatch({type:'start',seed:42})
  return game
}

test('presentation blends the last two fixed poses without stepping or mutating the simulation',()=>{
  const game=start(),reference=start()
  reference.advance(dt,gas)
  const previous=reference.getScene().truck.pose.position.z
  reference.advance(dt,gas)
  const current=reference.getScene().truck.pose.position.z
  game.advance(2.5*dt,gas)
  const scene=game.getScene(),render=game.getRenderScene()
  expect(current).toBeGreaterThan(previous)
  expect(scene.truck.pose.position.z).toBe(current)
  expect(render.truck.pose.position.z).toBeCloseTo((previous+current)/2,10)
  expect(render.truck.velocity).toEqual(scene.truck.velocity)
  expect(render.chunks).toBe(scene.chunks)
  const tree=scene.objects.find(o=>o.kind==='tree')!
  expect(render.objects.find(o=>o.id===tree.id)).toBe(tree)
  game.advance(dt/4,gas)
  expect(game.getScene().truck.pose.position.z).toBe(current)
  const later=game.getRenderScene().truck.pose.position.z
  expect(later).toBeCloseTo(previous+(current-previous)*.75,10)
  expect(game.getRenderScene().truck.pose.position.z).toBe(later)
  render.truck.pose.position.z=-100
  expect(game.getScene().truck.pose.position.z).toBe(current)
})

test('an accepted non-motion command preserves the current blend without changing fixed step timing',()=>{
  const game=start(),reference=start()
  game.advance(1.5*dt,gas)
  reference.advance(dt,gas)
  const before=game.getRenderScene()
  game.dispatch({type:'preferences',patch:{muted:true}})
  game.advance(.5*dt,gas)
  expect(game.getScene().truck.pose).toEqual(reference.getScene().truck.pose)
  expect(game.getRenderScene().truck.pose).toEqual(reference.getScene().truck.pose)
  expect(game.getRenderScene().cameraSnapId).toBe(before.cameraSnapId)
  game.advance(.75*dt,gas)
  reference.advance(1.25*dt,gas)
  expect(game.getRenderScene().truck.pose.position.z).toBeCloseTo(reference.getRenderScene().truck.pose.position.z,10)
})

test('poses blend each position coordinate and take the short path across angular wrap',()=>{
  const previous={...pose(0,2,4,Math.PI-.1),pitch:-Math.PI+.2,roll:2*Math.PI-.3}
  const current={...pose(2,4,6,-Math.PI+.1),pitch:Math.PI-.2,roll:.3}
  const render=presentPose(current,previous,.5)
  expect(render.position).toEqual({x:1,y:3,z:5})
  expect(render.yaw).toBeCloseTo(Math.PI,10)
  expect(render.pitch).toBeCloseTo(-Math.PI,10)
  expect(render.roll).toBeCloseTo(2*Math.PI,10)
})

test('enemy poses match by id while arrivals and removals use current membership',()=>{
  const game=start(),active=game.getScene().objects.filter(o=>o.id.startsWith('mob:'))
  const [chasing,departing]=active
  chasing.pose.position={x:32,y:0,z:23}
  departing.pose.position={x:32,y:0,z:186}
  game.advance(1.5*dt,idle)
  const scene=game.getScene(),render=game.getRenderScene()
  const current=scene.objects.find(o=>o.id===chasing.id)!
  const interpolated=render.objects.find(o=>o.id===chasing.id)!
  expect(current.pose.position.z).toBeLessThan(23)
  expect(interpolated.pose.position.z).toBeCloseTo((23+current.pose.position.z)/2,10)
  expect(render.objects.some(o=>o.id===departing.id)).toBe(false)
  scene.truck.pose.position.z=1000
  game.advance(dt,idle)
  const relocated=game.getScene(),newRender=game.getRenderScene()
  const arrivals=relocated.objects.filter(o=>o.id.startsWith('mob:')&&!active.some(e=>e.id===o.id))
  expect(arrivals.length).toBeGreaterThan(0)
  for(const enemy of arrivals)expect(newRender.objects.find(o=>o.id===enemy.id)?.pose).toEqual(enemy.pose)
})

test('pause, resume, recovery, garage and restart reset interpolation',()=>{
  const game=start()
  game.advance(1.5*dt,gas)
  const driving=game.getRenderScene()
  expect(driving.truck.pose).not.toEqual(game.getScene().truck.pose)
  expect(game.dispatch({type:'pause'}).ok).toBe(true)
  const paused=game.getRenderScene()
  expect(paused.cameraSnapId).not.toBe(driving.cameraSnapId)
  expect(paused.truck.pose).toEqual(game.getScene().truck.pose)
  game.advance(.2,gas)
  expect(game.getRenderScene().truck.pose).toEqual(paused.truck.pose)
  game.dispatch({type:'resume'})
  game.advance(dt/2,gas)
  const resumed=game.getRenderScene()
  expect(resumed.truck.pose).toEqual(paused.truck.pose)
  expect(resumed.cameraSnapId).not.toBe(paused.cameraSnapId)
  game.getScene().truck.pose.position.x=60
  expect(game.dispatch({type:'recover'}).ok).toBe(true)
  const recovered=game.getRenderScene()
  expect(recovered.runId).toBe(resumed.runId)
  expect(recovered.cameraSnapId).not.toBe(resumed.cameraSnapId)
  expect(recovered.truck.pose).toEqual(game.getScene().truck.pose)
  expect(recovered.truck.pose.position.x).toBeLessThan(60)
  game.dispatch({type:'pause'});game.dispatch({type:'garage'})
  expect(game.getRenderScene().runId).toBe(null)
  game.dispatch({type:'start',seed:42})
  expect(game.getRenderScene().runId).not.toBe(recovered.runId)
  expect(game.getRenderScene().truck.pose).toEqual(game.getScene().truck.pose)
})

test('a fixed step that finishes the campaign presents the final pose immediately',()=>{
  const game=start(),truck=game.getScene().truck
  const driver=game.getRenderScene()
  truck.pose.position.z=4999.99
  truck.velocity.z=12
  game.advance(1.5*dt,idle)
  const finish=game.getRenderScene()
  expect(finish.phase).toBe('victory')
  expect(finish.truck.pose).toEqual(game.getScene().truck.pose)
  expect(finish.cameraSnapId).not.toBe(driver.cameraSnapId)
  expect(finish.runId).toBe(driver.runId)
})
