import {expect,test} from 'vitest'
import {cards} from '../src/config/balance'
import {createGame} from '../src/game/core'
import {addFuel,contacts,settleImpacts} from '../src/game/core/combat'
import {newRun} from '../src/game/core/run'
import {roadOutcome,settleRoadStep} from '../src/game/core/outcome'
import {freshSave,load} from '../src/game/persistence'
import {canReroll,draw,randomStream,shop} from '../src/game/progression'
import {emergencyStation,object,roadX,world} from '../src/game/world'
import type {Enemy} from '../src/game/enemies'

const gas={throttle:1,brake:0,steer:0,handbrake:false}
const idle={...gas,throttle:0}
const silent=()=>{}
function port(initial:string|null=null){let data=initial;return {read:()=>data,write:(next:string)=>{data=next}}}

test('menus publish immediately and paused time does not accumulate',()=>{
  const game=createGame({storage:port()});game.dispatch({type:'start',seed:42});const ui=game.getUi()
  game.advance(1/60,gas);expect(game.getUi()).toBe(ui);game.dispatch({type:'pause'})
  const z=game.getScene().truck.pose.position.z;game.advance(120,gas);expect(game.getScene().truck.pose.position.z).toBe(z)
  game.dispatch({type:'resume'});game.advance(120,gas);expect(game.getScene().truck.pose.position.z-z).toBeLessThan(1)
})
test('twenty base kills purchase a tank that survives reload',()=>{
  const save=freshSave(),r=newRun(123,save)
  for(let i=0;i<20;i++){
    const e:Enemy={kind:'walker',max:30,hp:30,touch:false,contactTime:0,clock:0,view:object(123,`test:${i}`,'walker',32,2)}
    settleImpacts(r,save,[{e,n:300},{e,n:300}],silent,true)
  }
  expect(r.dealt).toBe(600);expect(save.scrap).toBe(100);expect(save.lifetimeKills).toBe(20)
  const storage=port(JSON.stringify(save)),g=createGame({storage});expect(g.dispatch({type:'buy',part:'tank'})).toEqual({ok:true})
  const next=createGame({storage});next.dispatch({type:'start',seed:2});expect(next.getUi().run?.maxFuel).toBe(115);expect(next.getUi().save.scrap).toBe(0)
})
test('weighted offers reserve an upgrade, skip maxed cards and exhaust cleanly',()=>{
  const random=randomStream(1),drawn=draw({shield:2},'shield',random)
  expect(drawn[0].id).toBe('shield');expect(new Set(drawn.map(v=>v.id)).size).toBe(3)
  const maxed=Object.fromEntries(Object.keys(cards).map(id=>[id,5]));expect(draw(maxed,'',random)).toEqual([])
  maxed.gun=4;expect(draw(maxed,'',random).map(c=>c.id)).toEqual(['gun'])
})
test('station rerolls require a different option and preserve the owned slot',()=>{
  const levels=Object.fromEntries(Object.keys(cards).map(id=>[id,5]));levels.shield=4;levels.gun=4;levels.drone=4
  const first=draw(levels,'shield',()=>0);expect(canReroll(levels,first)).toBe(false)
  delete levels.magnet
  expect(canReroll(levels,first)).toBe(true)
  const next=draw(levels,'shield',()=>0,first)
  expect(next[0].id).toBe('shield');expect(next.map(card=>card.id)).toContain('magnet');expect(new Set(next.map(card=>card.id)).size).toBe(3)
})
test('terrain revisits reproduce geometry and neighboring samples meet',()=>{
  const w=world(91),p={x:32,y:0,z:100};w.update(p);const original=w.chunks
  const first=original.find(c=>c.id==='0:0')!,next=original.find(c=>c.id==='0:1')!
  expect(first.road[8]).toEqual(next.road[0]);expect(first.heights.slice(-9)).toEqual(next.heights.slice(0,9))
  w.update({...p,z:800});w.update(p);expect(w.chunks).toEqual(original)
})
test('solid contact needs separation to register another impact',()=>{
  const s=freshSave(),r=newRun(33,s);r.mobs.active.clear();const o=r.land.scenery.find(o=>o.kind==='wreck'||o.kind==='barrier')!
  r.truck.pose.position={...o.pose.position,x:o.pose.position.x+.3};r.truck.speed=22;contacts(r,s,silent,1/60);const hp=r.durability;expect(hp).toBeLessThan(100)
  for(let i=0;i<120;i++){r.truck.pose.position.x=o.pose.position.x+.3;r.truck.speed=10;contacts(r,s,silent,1/60)}expect(r.durability).toBe(hp)
})
test('protected arrival refills once and requires one choice and deliberate departure',()=>{
  const game=createGame({storage:port(JSON.stringify({...freshSave(),scrap:50}))});game.dispatch({type:'start',seed:7})
  for(let i=0;i<2200&&game.getUi().phase==='driving';i++)game.advance(.2,idle)
  expect(game.getUi().phase).toBe('autoTravel');const before=game.getUi().run!
  for(let i=0;i<22;i++)game.advance(.2,gas)
  const u=game.getUi();expect(u.phase).toBe('station');expect(u.run?.kills).toEqual(before.kills);expect(u.run?.stage).toBe(0);expect(u.run?.fuel).toBe(100)
  expect(game.getScene().truck.pose.position.z).toBeGreaterThan(95);expect(u.run?.distanceM).toBe(before.distanceM)
  expect(game.dispatch({type:'depart'}).ok).toBe(false)
  const previous=u.offer!
  expect(game.dispatch({type:'reroll'})).toEqual({ok:true})
  const rerolled=game.getUi()
  expect(rerolled.save.scrap).toBe(u.save.scrap-50);expect(rerolled.station?.rerollCost).toBe(null)
  expect(rerolled.offer!.cards.some(card=>!previous.cards.some(old=>old.id===card.id))).toBe(true)
  expect(game.dispatch({type:'choosePerk',offerId:previous.id,perk:previous.cards[0].id})).toEqual({ok:false,reason:'stale'})
  const next=rerolled.offer!
  game.dispatch({type:'choosePerk',offerId:next.id,perk:next.cards[0].id});game.dispatch({type:'depart'});expect(game.getUi().run?.stage).toBe(1);expect(game.dispatch({type:'depart'}).ok).toBe(false)
})
test('destruction overrides finish, and a valid finish overrides empty fuel',()=>{
  const r=newRun(9,freshSave());r.truck.pose.position={x:roadX(9,5000),y:0,z:5000.1};r.fuel=0
  expect(roadOutcome(r,4999.9)).toBe('victory');r.durability=0;expect(roadOutcome(r,4999.9)).toBe('defeat');r.durability=1;r.truck.pose.position.x+=20;expect(roadOutcome(r,4999.9)).toBe('autoTravel')
})
test('final player impacts pay out on victory, defeat and fuel depletion',()=>{
  const cases=[
    {outcome:'victory',z:5000.1,fuel:0,hull:10},
    {outcome:'defeat',z:5000.1,fuel:0,hull:3},
    {outcome:'autoTravel',z:110,fuel:0,hull:10},
  ]
  for(const {outcome,z,fuel,hull} of cases){
    const save=freshSave(),r=newRun(9,save),x=roadX(r.seed,z),events:string[]=[]
    r.truck.pose.position={x,y:0,z};r.truck.speed=25;r.fuel=fuel;r.durability=hull
    r.perks={vampire:5,recycler:5};r.kills.walker=9
    r.mobs.active.clear()
    r.mobs.active.set('final',{kind:'walker',max:30,hp:30,touch:false,contactTime:0,clock:0,view:object(r.seed,'final','walker',x,z)})
    expect(settleRoadStep(r,save,{x,y:0,z:z-.5},e=>events.push(e.kind),1/60)).toBe(outcome)
    expect(r.kills.walker).toBe(10);expect(r.dealt).toBe(30);expect(save.scrap).toBe(5);expect(r.xp).toBe(1)
    expect(events).toEqual(['impact','kill']);expect(r.fuel).toBe(0)
    if(outcome==='defeat'){expect(r.durability).toBe(0);expect(r.distanceM).toBeLessThan(5000)}
    if(outcome==='victory')expect(r.distanceM).toBe(5000)
  }
})
test('off-road shortcuts and repeated travel do not earn progress or kinetic healing',()=>{
  const save=freshSave(),r=newRun(9,save);r.mobs.active.clear();r.perks.kinetic=1;r.durability=50
  const at=(z:number,offset:number)=>{
    const prior={...r.truck.pose.position}
    r.truck.pose.position={x:roadX(r.seed,z)+offset,y:0,z}
    return settleRoadStep(r,save,prior,silent,1/60)
  }
  expect(at(125,10)).toBe('driving');const earned=r.distanceM
  expect(earned).toBe(r.land.progress(125));expect(r.durability).toBe(51)
  at(150,30);at(450,30);at(475,10)
  expect(r.distanceM).toBe(earned);expect(r.durability).toBe(51)
  at(540,10);const afterReentry=r.distanceM
  expect(afterReentry).toBeCloseTo(earned+r.land.progress(540)-r.land.progress(475))
  expect(r.durability).toBe(51)
  at(100,0);expect(r.distanceM).toBe(afterReentry)
  at(540,0);const filledGap=r.distanceM
  expect(filledGap).toBeCloseTo(r.land.progress(540));expect(r.durability).toBe(55)
  at(100,0);at(540,0);expect(r.distanceM).toBe(filledGap);expect(r.durability).toBe(55)
  at(590,0);expect(r.distanceM).toBeCloseTo(r.land.progress(590));expect(r.durability).toBe(55)
  at(4999.9,30);expect(at(5000.1,10)).toBe('driving');expect(r.distanceM).toBeLessThan(5000)
  at(4999.9,0);expect(at(5000.1,0)).toBe('victory');expect(r.distanceM).toBe(5000)
})
test('campaign victory credits skipped route before continuing into endless',()=>{
  const save=freshSave(),r=newRun(9,save);r.mobs.active.clear();r.perks.kinetic=1;r.durability=50
  const at=(priorZ:number,z:number)=>{
    r.truck.pose.position={x:roadX(r.seed,z),y:0,z}
    return settleRoadStep(r,save,{x:roadX(r.seed,priorZ),y:0,z:priorZ},silent,1/60)
  }
  expect(at(4999.9,5000.1)).toBe('victory');expect(r.distanceM).toBe(5000);expect(r.durability).toBe(50)
  r.mode='endless';at(100,300);expect(r.distanceM).toBe(5000);expect(r.durability).toBe(50)
  at(4999,5001);expect(r.distanceM).toBeCloseTo(5000+r.land.progress(5001)-r.land.progress(5000));expect(r.durability).toBe(50)
})
test('last controlled distance heals on empty fuel without overriding lethal impact',()=>{
  for(const lethal of [false,true]){
    const save=freshSave(),r=newRun(9,save);r.mobs.active.clear();r.perks.kinetic=1;r.fuel=0
    r.distanceM=99;r.durability=lethal?3:50
    const z=110,x=roadX(r.seed,z)
    r.truck.pose.position={x,y:0,z};r.truck.speed=20
    r.mobs.active.set('contact',{kind:'walker',max:30,hp:30,touch:false,contactTime:0,clock:0,view:object(r.seed,'contact','walker',x,z)})
    const outcome=settleRoadStep(r,save,{x:roadX(r.seed,108),y:0,z:108},silent,1/60)
    expect(outcome).toBe(lethal?'defeat':'autoTravel')
    expect(r.distanceM).toBeGreaterThan(100);expect(r.durability).toBe(lethal?0:48)
  }
})
test('revisiting restores surviving enemies with damage but never restores a paid kill',()=>{
  const save=freshSave(),r=newRun(9,save),road=r.truck.pose.position
  const [killed,survivor]=[...r.mobs.active.values()]
  settleImpacts(r,save,[{e:killed,n:300},{e:survivor,n:11}],silent,true)
  const hp=survivor.hp,pos={...survivor.view.pose.position}
  r.mobs.update({...road,z:610},2,0);expect(r.mobs.active.has(survivor.view.id)).toBe(false)
  r.mobs.update(road,2,0)
  const revisited=r.mobs.active.get(survivor.view.id)
  expect(revisited?.hp).toBe(hp);expect(revisited?.view.pose.position).toEqual(pos);expect(revisited?.kind).toBe('walker')
  expect(r.mobs.active.has(killed.view.id)).toBe(false);expect(save.scrap).toBe(5)
  settleImpacts(r,save,[{e:revisited!,n:300}],silent,true)
  r.mobs.update({...road,z:610},2,0);r.mobs.update(road,2,0)
  expect(r.mobs.active.has(survivor.view.id)).toBe(false);expect(save.scrap).toBe(10)
})
test('overlapping enemies attack periodically without repeating collision effects',()=>{
  const save=freshSave(),r=newRun(9,save),[e]=r.mobs.active.values();r.mobs.active.clear();r.mobs.active.set(e.view.id,e)
  r.truck.pose.position={...e.view.pose.position}
  const contact=()=>contacts(r,save,silent,1/60)
  expect(contact()).toHaveLength(1);expect(r.durability).toBe(97)
  for(let i=0;i<45;i++)expect(contact()).toHaveLength(0)
  r.truck.pose.position.x=e.view.pose.position.x+2.4
  for(let i=0;i<30;i++)expect(contact()).toHaveLength(0)
  r.truck.pose.position.x=e.view.pose.position.x
  for(let i=0;i<44;i++)expect(contact()).toHaveLength(0)
  expect(r.durability).toBe(97)
  expect(contact()).toEqual([{e,n:0}]);expect(r.durability).toBe(94)
  r.truck.speed=20
  for(let i=0;i<89;i++)contact()
  expect(contact()).toEqual([{e,n:0}]);expect(r.durability).toBe(91);expect(r.truck.speed).toBe(20)
  r.truck.pose.position.z+=8;contact();r.truck.pose.position.z-=8
  expect(contact()[0].n).toBeGreaterThan(0);expect(r.durability).toBe(88);expect(r.truck.speed).toBeLessThan(20)
})
test('emergency sites respect camera clearance except for pre-finish side bays',()=>{
  const seed=1,p={x:roadX(seed,101),y:0,z:101};expect(emergencyStation(seed,p,true,0,new Set()).pose.position.z-p.z).toBeGreaterThan(95)
  const bay=emergencyStation(seed,{...p,z:4998},true,2,new Set()).pose.position;expect(bay.z).toBeLessThan(5000);expect(bay.x-roadX(seed,bay.z)).toBeGreaterThan(7)
})
test('invalid storage recovers and unavailable storage remains playable',()=>{
  expect(load(port('bad')).status).toBe('invalid');const g=createGame({storage:{read:()=>{throw Error()},write:()=>{throw Error()}}})
  expect(g.getUi().storage).toBe('unavailable');expect(g.dispatch({type:'start'}).ok).toBe(true)
})
test('stage fuel allowance and max part level cannot be exceeded',()=>{
  const s=freshSave(),r=newRun(2,s);r.fuel=0;addFuel(r,s,100);addFuel(r,s,100);expect(r.fuel).toBe(50)
  s.parts.tank=5;expect(shop(s.parts).find(q=>q.id==='tank')?.cost).toBe(null)
})
