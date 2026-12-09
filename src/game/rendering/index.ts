import * as T from 'three'
import type { SceneFrame, GameEvent, Preferences, WorldObject } from '../contracts'
import { garageModel, truckModel, objectModel } from './models'
import { chunkGeometry, groundTexture } from './ground'

export function createRenderer(canvas:HTMLCanvasElement) {
  const gl=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  gl.shadowMap.enabled=true; gl.shadowMap.type=T.BasicShadowMap
  const scene=new T.Scene(), sky=new T.Color(0x9a9d8b), camera=new T.OrthographicCamera(-1,1,1,-1,.1,220)
  scene.background=sky; scene.fog=new T.Fog(sky,80,155)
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
  const models=new Map<string,T.BufferGeometry>(), batches=new Map<string,T.InstancedMesh>()
  const ring=new T.RingGeometry(.79,1,14), streak=new T.BoxGeometry(), fx=Array.from({length:36},()=>{
    const mesh=new T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>(ring,new T.MeshBasicMaterial({color:0xff9d54,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}))
    mesh.visible=false; scene.add(mesh); return {mesh,age:1,duration:.4,size:2,beam:false}
  })
  const dummy=new T.Object3D(), follow=new T.Vector3(), aim=new T.Vector3(), target=new T.Vector3(), source=new T.Vector3(), direction=new T.Vector3(), axis=new T.Vector3(0,0,1)
  let aspect=1,span=24,partsKey='',run:SceneFrame['runId']|undefined,shake=0,cursor=0,previousTime=-1,lastTick=0,clock=0,disposed=false
  function resize(w:number,h:number,dpr:number) {
    if(disposed || w<=0 || h<=0) return
    aspect=w/h; gl.setPixelRatio(Math.min(1.5,Math.max(.5,dpr),1440/w,1000/h)); gl.setSize(w,h,false)
  }
  function clearGround() { for(const mesh of ground.values()){ scene.remove(mesh); mesh.geometry.dispose() }; ground.clear() }
  function placeObject(obj:WorldObject,frame:SceneFrame) {
    const p=obj.pose.position, dx=p.x-follow.x,dz=p.z-follow.z
    if(dx*dx+dz*dz>95*95) return
    const tx=p.x-frame.truck.pose.position.x,tz=p.z-frame.truck.pose.position.z
    const faded=(obj.kind==='building'||obj.kind==='tree') && tx+tz<0 && tx+tz> -19 && Math.abs(tx-tz)<6
    const key=obj.kind+(faded?':ghost':'')
    let batch=batches.get(key)
    if(!batch || batch.count===batch.instanceMatrix.count) {
      let geometry=models.get(obj.kind)
      if(!geometry){geometry=objectModel(obj.kind); models.set(obj.kind,geometry)}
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
  function render(frame:SceneFrame,events:readonly GameEvent[],elapsedSeconds:number,preferences:Preferences) {
    if(disposed) return
    const now=performance.now()/1000, dt=Math.min(.09,Math.max(0,elapsedSeconds>previousTime && previousTime>=0?elapsedSeconds-previousTime:lastTick?now-lastTick:1/60))
    lastTick=now; previousTime=elapsedSeconds
    const parked=frame.phase==='garage', frozen=frame.phase==='paused'||frame.phase==='perk', changed=run!==frame.runId
    if(!frozen) clock+=dt
    const pose=frame.truck.pose,p=pose.position,v=frame.truck.velocity,speed=Math.hypot(v.x,v.z), key=JSON.stringify(frame.truck.parts)
    if(key!==partsKey){truck.geometry.dispose(); truck.geometry=truckModel(frame.truck.parts); partsKey=key}
    truck.position.set(p.x,p.y,p.z); truck.rotation.set(pose.pitch,parked?pose.yaw+Math.PI:pose.yaw,pose.roll,'YXZ'); shield.visible=frame.truck.shield>0
    garage.visible=parked; garage.position.copy(truck.position)
    aim.set(p.x+T.MathUtils.clamp(v.x*.26,-6,6),p.y+.8,p.z+T.MathUtils.clamp(v.z*.26,-6,6))
    if(changed || follow.distanceToSquared(aim)>100){follow.copy(aim); shake=0}
    else follow.lerp(aim,1-Math.exp(-dt*7))
    const desired=parked?11.2:29+Math.min(7,speed*.25)
    span=changed?desired:T.MathUtils.lerp(span,desired,1-Math.exp(-dt*3))
    const height=Math.min(span/Math.min(1,aspect),54,100/Math.max(1,aspect)), width=height*aspect
    camera.left=-width/2; camera.right=width/2; camera.top=height/2; camera.bottom=-height/2; camera.updateProjectionMatrix()
    if(changed){clearGround(); run=frame.runId; for(const item of fx) item.mesh.visible=false}
    const active=new Set<string>()
    if(!parked) for(const c of frame.chunks) {
      active.add(c.id)
      if(!ground.has(c.id)) {const mesh=new T.Mesh(chunkGeometry(c),surface); mesh.receiveShadow=true; scene.add(mesh); ground.set(c.id,mesh)}
    }
    for(const [id,mesh] of ground) if(!active.has(id)){ scene.remove(mesh); mesh.geometry.dispose(); ground.delete(id) }
    for(const batch of batches.values()) batch.count=0
    if(!parked) for(const obj of frame.objects) placeObject(obj,frame)
    for(const batch of batches.values()){batch.visible=batch.count>0; if(batch.visible) batch.instanceMatrix.needsUpdate=true}
    for(const event of events) {
      if(event.kind==='impact') shake=Math.min(.48,.16+(event.strength??1)*.025)
      const item=fx[cursor++%fx.length]!, m=item.mesh, at=event.at??p, id=(event.perkId??'').toLowerCase()
      item.age=0; item.duration=event.kind==='perkFx'?.36:.48; item.size=event.kind==='perkFx'?5:event.kind==='kill'?1.5:2.5
      item.beam=event.kind==='perkFx' && /lightning|gun|drone|flame/.test(id) && !!event.at
      m.visible=true; m.material.color.setHex(event.kind==='pickup'?0xb4e3a9:event.kind==='kill'?0xbc5847:/lightning|shield|shock/.test(id)?0x9fe0dd:0xffaa4d)
      if(item.beam){source.set(p.x,p.y+1.5,p.z); target.set(at.x,at.y+.8,at.z); direction.subVectors(target,source); m.geometry=streak; m.position.copy(source).lerp(target,.5); m.scale.set(.12,.12,Math.max(.12,direction.length())); m.quaternion.setFromUnitVectors(axis,direction.normalize())}
      else {m.geometry=ring; m.position.set(at.x,at.y+.23,at.z); m.rotation.set(-Math.PI/2,0,0)}
    }
    for(const item of fx) if(item.mesh.visible){item.age+=frozen?0:dt; const t=item.age/item.duration; item.mesh.visible=t<1; item.mesh.material.opacity=Math.max(0,.92*(1-t)); if(!item.beam)item.mesh.scale.setScalar(.3+t*item.size)}
    shake*=Math.exp(-dt*12); const amplitude=preferences.reducedShake?0:shake
    target.copy(follow); target.x+=Math.sin(clock*93)*amplitude; target.z+=Math.cos(clock*79)*amplitude
    camera.position.copy(target).add(direction.set(-57,57,-57)); camera.lookAt(target)
    light.target.position.copy(follow); light.position.copy(follow).add(direction.set(-23,37,15))
    gl.render(scene,camera)
  }
  function dispose() {
    if(disposed)return; disposed=true; clearGround()
    for(const batch of batches.values()) batch.dispose(); for(const geometry of models.values())geometry.dispose()
    for(const item of fx)item.mesh.material.dispose(); ring.dispose(); streak.dispose(); shield.material.dispose(); shield.geometry.dispose(); garage.geometry.dispose(); truck.geometry.dispose(); solid.dispose(); ghost.dispose(); marker.dispose(); surface.dispose(); texture.dispose(); light.shadow.dispose(); scene.clear(); gl.dispose()
  }
  return {resize,render,dispose}
}
