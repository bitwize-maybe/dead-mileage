import * as T from 'three'
import type { ChunkView, RenderSceneFrame, Vec3 } from '../contracts'
import { Model } from './models'

function poolGeometry() {
  const model=new Model()
  model.piece('drum',0x691514,-.08,0,0,1.66,1,1.43,0,.2)
  model.piece('drum',0x8c1a17,.29,.12,.17,1.12,1,1.27,0,.4)
  model.piece('drum',0x7d1716,-.46,.08,-.41,.7,1,.6)
  model.piece('drum',0x731613,.68,.03,-.52,.38,1,.2,0,.5)
  model.piece('drum',0x731613,-.72,.04,.57,.29,1,.25)
  model.piece('drum',0x871b17,.26,.02,.94,.26,1,.17)
  return model.build()
}

function treadGeometry() {
  const model=new Model()
  for(let i=0;i<3;i++) {
    const z=(i-1)*.49
    model.box(0x711613,-.09,0,z,.17,1,.39,0,-.3)
    model.box(0x811a16,.09,.13,z-.13,.17,1,.39,0,.3)
  }
  return model.build()
}

function limbGeometry() {
  const model=new Model()
  model.box(0x616d61,-.09,.16,-.17,.29,.29,.54,0,-.24)
  model.box(0x827d5f,.03,.13,.21,.23,.23,.35,0,.46)
  model.box(0x891c19,-.16,.16,-.44,.22,.21,.13,0,-.24)
  model.box(0xc8b48c,-.17,.16,-.52,.08,.08,.11)
  return model.build()
}

function bodyGeometry() {
  const model=new Model()
  model.box(0x75837b,0,.24,-.21,.71,.48,.86)
  model.box(0x56635b,0,.15,.25,.58,.3,.28)
  model.box(0x313836,-.16,.14,.53,.26,.28,.59,0,-.12)
  model.box(0x414844,.18,.13,.48,.25,.26,.51,0,.26)
  model.box(0x65746a,-.41,.15,-.23,.23,.3,.61,0,-.22)
  model.box(0x65746a,.42,.15,-.19,.23,.3,.55,0,.3)
  model.box(0x813a31,0,.23,-.66,.28,.21,.14)
  return model.build()
}

function headGeometry() {
  const model=new Model()
  model.box(0xa6a380,0,.25,-.045,.52,.49,.5)
  model.box(0x4d5246,0,.27,-.245,.48,.43,.12)
  model.box(0xb7af8d,0,.24,.215,.38,.38,.16)
  for(const x of [-.115,.115])model.box(0x31332c,x,.498,.095,.08,.025,.075)
  model.box(0x8a483b,0,.438,.23,.22,.025,.07)
  return model.build()
}

function sampleGround(chunks:readonly ChunkView[],x:number,z:number,fallback:number) {
  for(const chunk of chunks) {
    const u=(x-chunk.origin.x)/chunk.sizeM, v=(z-chunk.origin.z)/chunk.sizeM
    if(u<0||u>1||v<0||v>1)continue
    const n=chunk.samplesPerSide, gx=u*(n-1), gz=v*(n-1)
    const i=Math.min(n-2,Math.floor(gx)), j=Math.min(n-2,Math.floor(gz)), tx=gx-i, tz=gz-j, start=i+j*n
    const a=chunk.heights[start]??0,b=chunk.heights[start+1]??0,c=chunk.heights[start+n]??0,d=chunk.heights[start+n+1]??0
    const land=chunk.origin.y+(tx+tz<=1?a+(b-a)*tx+(c-a)*tz:d+(c-d)*(1-tx)+(b-d)*(1-tz))
    const row=chunk.road[0]
    if(row&&x>=row.left.x&&x<=row.right.x)return Math.max(land,row.left.y+.09)
    if(row&&x>=row.left.x-1.54&&x<=row.right.x+1.54)return Math.max(land,row.left.y+.025)
    return land
  }
  return fallback
}

function variation(id:string) {
  let value=0
  for(let i=0;i<id.length;i++)value=Math.imul(value,31)+id.charCodeAt(i)|0
  return (value>>>0)%997/997
}

export function createRemainsRenderer(scene:T.Scene) {
  const blood=new T.MeshBasicMaterial({vertexColors:true}), flesh=new T.MeshLambertMaterial({vertexColors:true})
  const maxParts=256
  const pools=makeBatch(poolGeometry(),blood,128), marks=makeBatch(treadGeometry(),blood,512)
  const bodies=makeBatch(bodyGeometry(),flesh,maxParts), heads=makeBatch(headGeometry(),flesh,maxParts), limbs=makeBatch(limbGeometry(),flesh,maxParts)
  const batches=[pools,marks,bodies,heads,limbs], pose=new T.Object3D()

  function makeBatch(geometry:T.BufferGeometry,material:T.Material,capacity:number) {
    const batch=new T.InstancedMesh(geometry,material,capacity)
    batch.count=0;batch.visible=false;batch.frustumCulled=false;batch.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(batch)
    return batch
  }

  function draw(batch:T.InstancedMesh,position:Vec3,y:number,yaw:number,sx:number,sy:number,sz:number,chunks:readonly ChunkView[]) {
    const step=.25, dx=(sampleGround(chunks,position.x+step,position.z,y)-sampleGround(chunks,position.x-step,position.z,y))/(2*step)
    const dz=(sampleGround(chunks,position.x,position.z+step,y)-sampleGround(chunks,position.x,position.z-step,y))/(2*step)
    const sin=Math.sin(yaw), cos=Math.cos(yaw), localX=dx*cos-dz*sin, localZ=dx*sin+dz*cos
    pose.position.set(position.x,y,position.z);pose.rotation.set(-Math.atan(localZ),yaw,Math.atan(localX/Math.sqrt(1+localZ*localZ)),'YXZ')
    pose.scale.set(sx,sy,sz);pose.updateMatrix()
    batch.setMatrixAt(batch.count++,pose.matrix)
  }

  function render(frame:RenderSceneFrame,follow:Vec3) {
    for(const batch of batches){batch.count=0;batch.visible=false}
    if(frame.phase==='garage'||frame.runId===null)return
    const {remains,chunks}=frame
    function visible(position:Vec3) {
      const x=position.x-follow.x,z=position.z-follow.z
      return x*x+z*z<65*65
    }
    for(let i=remains.pools.length-1;i>=0&&pools.count<pools.instanceMatrix.count;i--) {
      const item=remains.pools[i]!, p=item.position
      if(!visible(p))continue
      const seed=variation(item.id), y=sampleGround(chunks,p.x,p.z,p.y)
      draw(pools,p,y+.012+seed*.009,seed*Math.PI*2,item.radius,.013,item.radius*(.75+seed*.35),chunks)
    }
    for(let i=remains.marks.length-1;i>=0&&marks.count<marks.instanceMatrix.count;i--) {
      const item=remains.marks[i]!, p=item.position
      if(!visible(p))continue
      const seed=variation(item.id), y=sampleGround(chunks,p.x,p.z,p.y)
      draw(marks,p,y+.028+seed*.009,item.yaw,1,.006,1,chunks)
    }
    for(let i=remains.parts.length-1;i>=0&&bodies.count+heads.count+limbs.count<maxParts;i--) {
      const item=remains.parts[i]!, p=item.position
      if(!visible(p))continue
      const batch=item.kind==='body'?bodies:item.kind==='head'?heads:limbs
      const y=sampleGround(chunks,p.x,p.z,p.y)
      draw(batch,p,y,item.yaw,item.scale,item.scale,item.scale,chunks)
    }
    for(const batch of batches){batch.visible=batch.count>0;if(batch.visible)batch.instanceMatrix.needsUpdate=true}
  }

  function dispose() {
    for(const batch of batches){scene.remove(batch);batch.dispose();batch.geometry.dispose()}
    blood.dispose();flesh.dispose()
  }

  return {render,dispose}
}
