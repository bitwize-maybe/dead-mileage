import {expect,test,vi} from 'vitest'
import {createGame} from '../src/game/core'
import type {Game} from '../src/game/contracts'
import {createInput} from '../src/game/input'
import {distance,roadX,upcomingStation} from '../src/game/world'

const seed=7,dt=1/60
const idle={throttle:0,brake:0,steer:0,handbrake:false}
const gas={...idle,throttle:1}
const checkpoint=upcomingStation(seed,740)

function start(){
  const game=createGame()
  expect(game.dispatch({type:'start',seed})).toEqual({ok:true})
  return game
}

function chooseStationPerk(game:Game){
  const offer=game.getUi().offer!
  expect(game.dispatch({type:'choosePerk',offerId:offer.id,perk:offer.cards[0].id})).toEqual({ok:true})
}

function ramWalker(game:Game){
  const scene=game.getScene(),walker=scene.objects.find(o=>o.kind==='walker')!
  expect(walker).toBeDefined()
  const position=scene.truck.pose.position
  Object.assign(walker.pose.position,{...position,z:position.z+2.7})
  scene.truck.velocity.z=24
  game.advance(dt,idle)
}

test('checkpoint departure keeps the parked pose and bay without paying for the same stop twice',()=>{
  const game=start(),truck=game.getScene().truck,approachM=151
  Object.assign(truck.pose.position,{x:roadX(seed,740),z:740-approachM})
  truck.velocity.z=approachM/dt/(1-dt*(1.9+9))
  game.advance(dt,idle)
  expect(game.dispatch({type:'enterStation'})).toEqual({ok:true})

  const arrival=game.getUi(),parked=game.getScene().truck.pose
  const parkedPose={...parked,position:{...parked.position}}
  expect(arrival.station).toMatchObject({id:checkpoint.id,creditsAwarded:1})
  expect(arrival.run).toMatchObject({stage:0,wavesCompleted:1,creditsEarned:1})
  expect(arrival.save).toMatchObject({credits:1,lifetimeWavesCompleted:1})
  expect(game.drainEvents().filter(e=>e.kind==='stationArrival')).toHaveLength(1)
  expect(game.dispatch({type:'depart'})).toEqual({ok:false,reason:'unavailable'})
  chooseStationPerk(game)
  expect(game.dispatch({type:'depart'})).toEqual({ok:true})
  expect(game.getUi()).toMatchObject({phase:'driving',offer:null,station:null})
  expect(game.getScene().truck.pose).toEqual(parkedPose)
  expect(game.getRenderScene().truck.pose).toEqual(parkedPose)
  expect(game.getScene().objects.filter(o=>o.id===checkpoint.id)).toEqual([checkpoint])

  game.advance(.2,idle)
  expect(game.getScene().truck.pose).toEqual(parkedPose)
  expect(game.getScene().truck.velocity).toEqual({x:0,y:0,z:0})
  expect(game.getUi().run?.canEnterStation).toBe(false)
  expect(game.dispatch({type:'enterStation'})).toEqual({ok:false,reason:'unavailable'})
  expect(game.dispatch({type:'depart'})).toEqual({ok:false,reason:'phase'})
  expect(game.getUi().run).toMatchObject({stage:1,wavesCompleted:1,creditsEarned:1,distanceM:arrival.run!.distanceM})
  expect(game.getUi().save).toEqual(arrival.save)
  expect(game.drainEvents().filter(e=>e.kind==='stationArrival')).toHaveLength(0)

  game.advance(.2,gas)
  expect(game.getScene().truck.pose.position.z).toBeGreaterThan(parkedPose.position.z)
  expect(game.getUi().phase).toBe('driving')
  expect(game.getScene().objects.filter(o=>o.id===checkpoint.id)).toEqual([checkpoint])
})

test('station transitions clear held controls and accept fresh input after departure',()=>{
  vi.stubGlobal('window',new EventTarget())
  vi.stubGlobal('document',new EventTarget())
  const game=start(),controller=createInput(game)
  try{
    Object.assign(game.getScene().truck.pose.position,checkpoint.pose.position)
    controller.press(1,'throttle')
    controller.press(2,'brake')
    controller.press(3,'handbrake')
    controller.startStick(4)
    controller.moveStick(4,.5)
    expect(controller.read()).toEqual({throttle:1,brake:1,steer:-.5,handbrake:true})

    expect(game.dispatch({type:'enterStation'})).toEqual({ok:true})
    expect(controller.read()).toEqual(idle)
    controller.press(1,'throttle')
    controller.startStick(4)
    controller.moveStick(4,.5)
    game.advance(.2,gas)
    chooseStationPerk(game)
    expect(game.dispatch({type:'depart'})).toEqual({ok:true})
    expect(controller.read()).toEqual(idle)
    game.advance(.2,controller.read())
    expect(game.getScene().truck.pose).toEqual(checkpoint.pose)

    controller.press(1,'throttle')
    game.advance(.2,controller.read())
    expect(game.getScene().truck.pose.position.z).toBeGreaterThan(checkpoint.pose.position.z)
  }finally{
    controller.dispose()
    vi.unstubAllGlobals()
  }
})

test('XP earned after departure waits until the truck leaves the serviced bay before opening an offer',()=>{
  const game=start(),truck=game.getScene().truck
  Object.assign(truck.pose.position,{...checkpoint.pose.position,z:checkpoint.pose.position.z-9})
  game.advance(dt,idle)
  for(let i=0;i<9;i++)ramWalker(game)
  expect(game.dispatch({type:'enterStation'})).toEqual({ok:true})
  expect(game.getUi().run).toMatchObject({xp:9,nextXp:10,kills:{walker:9}})
  const stationOfferId=game.getUi().offer!.id
  chooseStationPerk(game)
  expect(game.dispatch({type:'depart'})).toEqual({ok:true})

  ramWalker(game)
  game.advance(.2,idle)
  const inBay=game.getUi()
  expect(inBay).toMatchObject({phase:'driving',offer:null,run:{xp:10,nextXp:10,kills:{walker:10}}})
  expect(inBay.save.lifetimeKills).toBe(10)

  for(let i=0;i<25&&game.getUi().phase==='driving';i++)game.advance(.2,gas)
  const after=game.getUi()
  expect(after.phase).toBe('perk')
  expect(distance(game.getScene().truck.pose.position,checkpoint.pose.position)).toBeGreaterThanOrEqual(18)
  expect(after.offer?.id).toBeGreaterThan(stationOfferId)
  expect(after.run).toMatchObject({stage:1,xp:0,nextXp:12,kills:{walker:10}})
  expect(after.save.lifetimeKills).toBe(10)
})
