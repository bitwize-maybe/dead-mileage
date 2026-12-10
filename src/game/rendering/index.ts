import * as T from 'three'
import type { RenderSceneFrame, GameEvent, Preferences, WorldObject } from '../contracts'
import { garageModel, truckModel, objectModel, Model } from './models'
import { chunkGeometry, groundTexture } from './ground'
import { createRemainsRenderer } from './remains'
import { createWreckFire } from './wreckFire'
import { createGrass } from './grass'
import { createWeaponEffects } from './effects'
import { createPortfolio } from './portfolio'

const portfolioProps = ['tree','bench','sign'] as const

export function createRenderer(canvas:HTMLCanvasElement) {
  const gl=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  gl.shadowMap.enabled=true; gl.shadowMap.type=T.BasicShadowMap
  const scene=new T.Scene(), sky=new T.Color(0x9a9d8b), camera=new T.OrthographicCamera(-1,1,1,-1,.1,220)
  scene.background=sky; scene.fog=new T.Fog(sky,110,210)
  const light=new T.DirectionalLight(0xffe6bd,2.1)
  light.castShadow=true; light.shadow.mapSize.set(1024,1024); light.shadow.bias=-.00045; light.shadow.normalBias=.035
  Object.assign(light.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:115}); light.shadow.camera.updateProjectionMatrix()
  scene.add(light,light.target,new T.HemisphereLight(0xd5dfdf,0x867460,1.22))
  const solid=new T.MeshLambertMaterial({vertexColors:true}), ghost=solid.clone(), marker=new T.MeshLambertMaterial({vertexColors:true,fog:false})
  ghost.transparent=true; ghost.opacity=.23; ghost.depthWrite=false
  const texture=groundTexture(), surface=new T.MeshLambertMaterial({vertexColors:true,map:texture,side:T.DoubleSide})
  const garage=new T.Mesh(garageModel(),solid), truck=new T.Mesh(new T.BufferGeometry(),solid)
  for(const mesh of [garage,truck]) { mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh) }
  const shield=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0x9beae2,wireframe:true,transparent:true,opacity:.35,depthWrite:false}))
  shield.scale.set(1.7,1.53,2.94); shield.position.y=1.1; truck.add(shield)
  const ground=new Map<string,T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>>()
  const models=new Map<WorldObject['kind'],T.BufferGeometry>(), batches=new Map<string,T.InstancedMesh>()
  const loadedProps=new Set<WorldObject['kind']>()
  const ring=new T.RingGeometry(.79,1,14), fx=Array.from({length:36},()=>{
    const mesh=new T.Mesh(ring,new T.MeshBasicMaterial({color:0xff9d54,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}))
    mesh.rotation.x=-Math.PI/2; mesh.visible=false; scene.add(mesh); return {mesh,age:1,duration:.4,size:2}
  })
  const remains=createRemainsRenderer(scene), grass=createGrass(scene), wreckFire=createWreckFire(scene), weapons=createWeaponEffects(scene), bloodCapacity=384
  const bloodGeometry=new T.BoxGeometry(), bloodMaterial=new T.MeshBasicMaterial({color:0xc52c24}), blood=new T.InstancedMesh(bloodGeometry,bloodMaterial,bloodCapacity)
  blood.instanceMatrix.setUsage(T.DynamicDrawUsage); blood.frustumCulled=false; blood.count=0; scene.add(blood)
  const particles=Array.from({length:bloodCapacity},()=>({x:0,y:0,z:0,floor:0,vx:0,vy:0,vz:0,age:1,duration:0,size:0,yaw:0,spin:0,spray:false,landed:false}))
  const dummy=new T.Object3D(), follow=new T.Vector3(), aim=new T.Vector3(), target=new T.Vector3(), direction=new T.Vector3()
  let aspect=1,span=24,partsKey='',run:RenderSceneFrame['runId']|undefined,cameraSnapId:number|undefined,shake=0,cursor=0,bloodCursor=0,previousTime=-1,lastTick=0,clock=0,disposed=false
  let previousPhase:RenderSceneFrame['phase']|undefined
  const portfolio=createPortfolio(refreshPortfolio)
  function fallbackProp(kind:'bench'|'sign') {
    const model=new Model(), b=model.box.bind(model)
    if(kind==='bench') {
      b(0x8b6545,0,.7,0,2,.16,.62); b(0x8b6545,0,1.14,-.27,2,.72,.13)
      for(const side of [-1,1]) b(0x41494a,side*.78,.35,0,.12,.7,.5)
    } else {
      b(0x545450,0,1.1,0,.12,2.2,.12); b(0xd0a44c,0,2.15,0,1.25,.76,.14)
      b(0x343b37,0,2.15,.08,.82,.12,.03)
    }
    return model.build()
  }
  function refreshPortfolio() {
    if(disposed) return
    for(const kind of portfolioProps) {
      if(loadedProps.has(kind)) continue
      const asset=portfolio.get(kind)
      if(!asset) continue
      const previous=models.get(kind), geometry=asset.clone()
      models.set(kind,geometry); loadedProps.add(kind)
      for(const key of [kind,`${kind}:ghost`]) {
        const batch=batches.get(key)
        if(batch) batch.geometry=geometry
      }
      previous?.dispose()
    }
  }
  function resize(w:number,h:number,dpr:number) {
    if(disposed || w<=0 || h<=0) return
    aspect=w/h; gl.setPixelRatio(Math.min(1.5,Math.max(.5,dpr),1440/w,1000/h)); gl.setSize(w,h,false)
  }
  function clearGround() { for(const mesh of ground.values()){ scene.remove(mesh); mesh.geometry.dispose() }; ground.clear() }
  function placeObject(obj:WorldObject,frame:RenderSceneFrame) {
    const p=obj.pose.position, dx=p.x-follow.x,dz=p.z-follow.z,tree=obj.kind==='tree'||obj.kind==='deadTree',range=tree?170:95
    if(dx*dx+dz*dz>range*range) return
    const tx=p.x-frame.truck.pose.position.x,tz=p.z-frame.truck.pose.position.z
    const faded=(obj.kind==='building'||tree) && tx+tz<0 && tx+tz> -19 && Math.abs(tx-tz)<6
    const key=obj.kind+(faded?':ghost':'')
    let batch=batches.get(key)
    if(!batch || batch.count===batch.instanceMatrix.count) {
      let geometry=models.get(obj.kind)
      if(!geometry) {
        if(obj.kind==='bench'||obj.kind==='sign') {
          if(portfolio.status(obj.kind)!=='failed') return
          geometry=fallbackProp(obj.kind)
        } else geometry=objectModel(obj.kind)
        models.set(obj.kind,geometry)
      }
      const important=obj.kind==='fuel'||obj.kind==='repair'||obj.kind==='station'||obj.kind==='gate'
      const next=new T.InstancedMesh(geometry,faded?ghost:important?marker:solid,batch?batch.count*2:32)
      next.instanceMatrix.setUsage(T.DynamicDrawUsage); next.frustumCulled=false; next.castShadow=!faded; next.receiveShadow=true; next.count=batch?.count??0
      if(batch){ next.instanceMatrix.array.set(batch.instanceMatrix.array); scene.remove(batch); batch.dispose() }
      batch=next; batches.set(key,batch); scene.add(batch)
    }
    const pickup=obj.kind==='fuel'||obj.kind==='repair', enemy=obj.kind==='walker'||obj.kind==='runner'||obj.kind==='brute'
    const sway=enemy?Math.sin(clock*(obj.kind==='runner'?10:5)+obj.id.length+p.z*.29)*.06:0
    dummy.position.set(p.x,p.y+(pickup?.25+.15*Math.sin(clock*3+p.x):0),p.z)
    dummy.rotation.set(obj.pose.pitch+sway,obj.pose.yaw+(pickup?clock*.9:0),obj.pose.roll+sway,'YXZ'); dummy.scale.set(obj.scale.x,obj.scale.y,obj.scale.z); dummy.updateMatrix()
    batch.setMatrixAt(batch.count++,dummy.matrix)
  }
  function render(frame:RenderSceneFrame,events:readonly GameEvent[],elapsedSeconds:number,preferences:Preferences) {
    if(disposed) return
    const now=performance.now()/1000, dt=Math.min(.09,Math.max(0,elapsedSeconds>previousTime && previousTime>=0?elapsedSeconds-previousTime:lastTick?now-lastTick:1/60))
    lastTick=now; previousTime=elapsedSeconds
    const phase=frame.phase, parked=phase==='garage', frozen=phase==='paused'||phase==='perk'||phase==='outOfFuel', changed=run!==frame.runId
    const effectStep=frozen?0:dt
    const pose=frame.truck.pose,p=pose.position,v=frame.truck.velocity,speed=Math.hypot(v.x,v.z),vehicleId=frame.truck.vehicleId??'pickup',key=JSON.stringify([vehicleId,frame.truck.parts])
    const snapped=cameraSnapId!==frame.cameraSnapId, phaseChanged=previousPhase!==phase
    const teleported=previousPhase!==undefined&&Math.hypot(p.x-truck.position.x,p.y-truck.position.y,p.z-truck.position.z)>13
    if(changed||teleported) weapons.reset()
    else if(phaseChanged&&phase!=='outOfFuel') weapons.breakTrail()
    previousPhase=phase
    clock+=effectStep
    if(key!==partsKey) {
      truck.geometry.dispose(); truck.geometry=truckModel(frame.truck.parts,vehicleId); partsKey=key
    }
    truck.position.set(p.x,p.y,p.z); truck.rotation.set(pose.pitch,parked?pose.yaw+Math.PI:pose.yaw,pose.roll,'YXZ'); shield.visible=frame.truck.shield>0
    garage.visible=parked; garage.position.copy(truck.position)
    aim.set(p.x+T.MathUtils.clamp(v.x*.26,-6,6),p.y+.8,p.z+T.MathUtils.clamp(v.z*.26,-6,6))
    if(changed || snapped || follow.distanceToSquared(aim)>100){follow.copy(aim); shake=0}
    else follow.lerp(aim,1-Math.exp(-dt*7))
    cameraSnapId=frame.cameraSnapId
    const desired=parked?11.2:29+Math.min(7,speed*.25)
    span=changed?desired:T.MathUtils.lerp(span,desired,1-Math.exp(-dt*3))
    const height=Math.min(span/Math.min(1,aspect),54,100/Math.max(1,aspect)), width=height*aspect
    camera.left=-width/2; camera.right=width/2; camera.top=height/2; camera.bottom=-height/2; camera.updateProjectionMatrix()
    if(changed){clearGround(); run=frame.runId; for(const item of fx) item.mesh.visible=false;for(const particle of particles)particle.age=particle.duration;blood.count=0}
    const active=new Set<string>()
    if(!parked) for(const c of frame.chunks) {
      active.add(c.id)
      if(!ground.has(c.id)) {const mesh=new T.Mesh(chunkGeometry(c),surface); mesh.receiveShadow=true; scene.add(mesh); ground.set(c.id,mesh)}
    }
    for(const [id,mesh] of ground) if(!active.has(id)){ scene.remove(mesh); mesh.geometry.dispose(); ground.delete(id) }
    for(const batch of batches.values()) batch.count=0
    if(!parked) for(const obj of frame.objects) placeObject(obj,frame)
    for(const batch of batches.values()){batch.visible=batch.count>0; if(batch.visible) batch.instanceMatrix.needsUpdate=true}
    remains.render(frame,follow)
    grass.update(frame,effectStep)
    wreckFire.update(frame,effectStep)
    weapons.update(events,effectStep)
    for(const event of events) {
      const remainsPop=event.kind==='perkFx'&&event.perkId==='remains-pop'
      if(!parked&&(event.kind==='kill'||remainsPop)&&event.at){
        const strength=T.MathUtils.clamp(event.strength??(remainsPop?.5:1),.2,2), count=Math.round((16+strength*14)*(remainsPop?.6:1))
        const rotation=Math.random()*Math.PI*2
        for(let i=0;i<count;i++){
          const particle=particles[bloodCursor++%particles.length]!, angle=rotation+i*2.399963+Math.random()*.45, spray=i%3!==0
          const speed=(spray?4+Math.random()*5:1.5+Math.random()*3)*(.75+strength*.3)*(remainsPop?.65:1)
          particle.x=event.at.x;particle.y=event.at.y+(remainsPop?.25:.65)+Math.random()*.55;particle.z=event.at.z;particle.floor=event.at.y
          particle.vx=Math.sin(angle)*speed;particle.vy=spray?1+Math.random()*3:3+Math.random()*3;particle.vz=Math.cos(angle)*speed
          particle.age=0;particle.duration=.55+Math.random()*.45;particle.size=spray?.09+Math.random()*.14:.18+Math.random()*.19
          particle.yaw=angle;particle.spin=(Math.random()-.5)*12;particle.spray=spray;particle.landed=false
        }
      }
      if(remainsPop)continue
      if(event.kind==='impact') shake=Math.min(.48,.16+(event.strength??1)*.025)
      const id=(event.perkId??'').toLowerCase()
      if(event.kind==='perkFx'&&(
        (event.attack&&(id==='gun'||id==='drone'||id==='chain'||id==='flame'))||
        id==='chain-start'||id==='critical-hit'||id==='trail-ground'||id==='shock-wave'||id==='infection'
      ))continue
      const item=fx[cursor++%fx.length]!, m=item.mesh, at=event.at??p
      item.age=0; item.duration=event.kind==='perkFx'?.36:.48; item.size=event.kind==='perkFx'?5:event.kind==='kill'?1.5:2.5
      m.visible=true; m.material.color.setHex(event.kind==='pickup'?0xb4e3a9:event.kind==='kill'?0xbc5847:/lightning|chain|shield|shock/.test(id)?0x9fe0dd:0xffaa4d)
      m.position.set(at.x,at.y+.23,at.z)
    }
    for(const item of fx) if(item.mesh.visible){item.age+=effectStep; const t=item.age/item.duration; item.mesh.visible=t<1; item.mesh.material.opacity=Math.max(0,.92*(1-t)); item.mesh.scale.setScalar(.3+t*item.size)}
    blood.count=0
    if(!parked)for(const particle of particles)if(particle.age<particle.duration){
      particle.age+=effectStep
      if(particle.age>=particle.duration)continue
      if(!particle.landed&&effectStep>0){
        particle.x+=particle.vx*effectStep;particle.z+=particle.vz*effectStep
        particle.y+=(particle.vy-8*effectStep)*effectStep;particle.vy-=16*effectStep
        particle.landed=particle.y<=particle.floor
      }
      const size=particle.size*(1-particle.age/particle.duration), thickness=particle.landed?size*.22:size
      const stretch=particle.spray?(particle.landed?1.8:2.4):1
      dummy.position.set(particle.x,Math.max(particle.floor+thickness*.5,particle.y),particle.z)
      dummy.rotation.set(particle.landed?0:particle.spray?-Math.atan2(particle.vy,7):particle.age*particle.spin,particle.yaw,0,'YXZ')
      dummy.scale.set(size,thickness,size*stretch);dummy.updateMatrix()
      blood.setMatrixAt(blood.count++,dummy.matrix)
    }
    blood.visible=blood.count>0
    if(blood.visible)blood.instanceMatrix.needsUpdate=true
    shake*=Math.exp(-dt*12); const amplitude=preferences.reducedShake?0:shake
    target.copy(follow); target.x+=Math.sin(clock*93)*amplitude; target.z+=Math.cos(clock*79)*amplitude
    camera.position.copy(target).add(direction.set(-57,57,-57)); camera.lookAt(target)
    light.target.position.copy(follow); light.position.copy(follow).add(direction.set(-23,37,15))
    gl.render(scene,camera)
  }
  function dispose() {
    if(disposed)return; disposed=true; clearGround(); portfolio.dispose()
    for(const batch of batches.values()) batch.dispose(); for(const geometry of models.values())geometry.dispose()
    remains.dispose();grass.dispose();wreckFire.dispose();weapons.dispose();blood.dispose();bloodGeometry.dispose();bloodMaterial.dispose()
    for(const item of fx)item.mesh.material.dispose(); ring.dispose(); shield.material.dispose(); shield.geometry.dispose(); garage.geometry.dispose(); truck.geometry.dispose(); solid.dispose(); ghost.dispose(); marker.dispose(); surface.dispose(); texture.dispose(); light.shadow.dispose(); scene.clear(); gl.dispose()
  }
  return {resize,render,dispose}
}
