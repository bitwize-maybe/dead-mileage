import * as T from 'three'
import type { ChunkView, RenderSceneFrame, WorldObject } from '../contracts'
import { randomStream } from '../progression'
import { forestDriveLimit, roadX } from '../world'

type Tuft = {
  x:number; y:number; z:number; slopeX:number; slopeZ:number;
  yaw:number; width:number; height:number; shade:number; masked:boolean;
  crush:number; lay:number;
}
type GrassChunk = {
  chunk:ChunkView; mesh:T.InstancedMesh; tufts:Tuft[]; settling:Set<number>; bayKey:string;
}
type PathPoint = {x:number; z:number; yaw:number; speed:number}

const palettes=[0x8e9a54,0x89995b,0xaaa065,0xaaa16d,0x98966a]
const tau=Math.PI*2
const angleDelta=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

function tuftGeometry() {
  const positions:number[]=[], colors:number[]=[]
  const random=randomStream(0x75439d), paint=new T.Color()
  type Point = [number,number,number,number]

  function face(a:Point,b:Point,c:Point,hue:number) {
    for(const [x,y,z,light] of [a,b,c]) {
      positions.push(x,y,z)
      paint.setHex(hue).multiplyScalar(light)
      colors.push(paint.r,paint.g,paint.b)
    }
  }

  for(let i=0;i<7;i++) {
    const angle=i*2.399963+random()*.4, sin=Math.sin(angle), cos=Math.cos(angle)
    const root=.04+random()*.23, width=.065+random()*.055
    const height=.52+random()*.48, bend=.18+random()*.35
    const hue=i===2||i===6?0xffe6af:0xe9f2c9
    const point=(level:number,side:number,light:number):Point=>{
      const reach=root+bend*level*level
      return [cos*reach-sin*side,level*height,sin*reach+cos*side,light]
    }
    const left=point(0,-width*.78,.34), right=point(0,width*.78,.38)
    const midLeft=point(.57,-width,.72), midRight=point(.57,width,.87), tip=point(1,0,1.14)
    face(left,midLeft,right,hue); face(right,midLeft,midRight,hue); face(midLeft,tip,midRight,hue)
  }

  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}

function terrainAt(chunk:ChunkView,x:number,z:number) {
  const n=chunk.samplesPerSide, spacing=chunk.sizeM/(n-1)
  const u=(x-chunk.origin.x)/spacing,v=(z-chunk.origin.z)/spacing
  const i=Math.floor(u),j=Math.floor(v), fx=u-i,fz=v-j, k=i+j*n
  const a=chunk.heights[k]??0,b=chunk.heights[k+1]??0,c=chunk.heights[k+n]??0,d=chunk.heights[k+n+1]??0
  if(fx+fz<=1) return {y:chunk.origin.y+a+(b-a)*fx+(c-a)*fz,slopeX:(b-a)/spacing,slopeZ:(c-a)/spacing}
  return {y:chunk.origin.y+d+(c-d)*(1-fx)+(b-d)*(1-fz),slopeX:(d-c)/spacing,slopeZ:(d-b)/spacing}
}

function onShoulder(chunk:ChunkView,x:number,z:number) {
  const {road}=chunk
  for(let i=1;i<road.length;i++) {
    const a=road[i-1]!,b=road[i]!
    const from=(a.left.z+a.right.z)*.5,to=(b.left.z+b.right.z)*.5
    if(z<Math.min(from,to)||z>Math.max(from,to)||from===to)continue
    const t=(z-from)/(to-from),left=T.MathUtils.lerp(a.left.x,b.left.x,t),right=T.MathUtils.lerp(a.right.x,b.right.x,t)
    const margin=Math.abs(right-left)*.11+.8
    return x>=Math.min(left,right)-margin&&x<=Math.max(left,right)+margin
  }
  return false
}

function footprint(obj:WorldObject,halfX:number,halfZ:number) {
  const {position:p,yaw}=obj.pose, c=Math.cos(yaw),s=Math.sin(yaw)
  return (x:number,z:number)=>{
    const dx=x-p.x,dz=z-p.z
    return Math.abs(dx*c-dz*s)<halfX*obj.scale.x&&Math.abs(dx*s+dz*c)<halfZ*obj.scale.z
  }
}

function nearChunk(chunk:ChunkView,x:number,z:number,radius:number) {
  const {origin,sizeM}=chunk
  return x+radius>=origin.x&&x-radius<=origin.x+sizeM&&z+radius>=origin.z&&z-radius<=origin.z+sizeM
}

function scatter(chunk:ChunkView,obstacles:readonly WorldObject[]) {
  const {origin,sizeM}=chunk, tufts:Tuft[]=[]
  const columns=Math.ceil(sizeM/1.05), spacing=sizeM/columns
  const seed=Math.imul(origin.x,83492791)^Math.imul(origin.z,19349663)^0x295a4d39
  const masks=obstacles.filter(o=>nearChunk(chunk,o.pose.position.x,o.pose.position.z,8))
    .map(o=>o.kind==='building'?footprint(o,4,5.5):footprint(o,1.1,1.1))

  for(let j=0;j<columns;j++) for(let i=0;i<columns;i++) {
    const random=randomStream(seed^Math.imul(i+j*columns+1,73856093))
    const x=origin.x+(i+.075+random()*.85)*spacing,z=origin.z+(j+.075+random()*.85)*spacing
    if(Math.abs(x-roadX(0,z))>forestDriveLimit-.8||onShoulder(chunk,x,z))continue
    const growth=.5+.24*Math.sin(z*.29+x*.26)+.2*Math.sin(z*.12-x*.43)
    if(random()>.46+growth*.49||masks.some(mask=>mask(x,z)))continue
    tufts.push({x,z,...terrainAt(chunk,x,z),yaw:random()*tau,width:.66+random()*.76,
      height:.39+growth*.35+random()*.46,shade:.72+random()*.43,masked:false,crush:0,lay:0})
  }
  return tufts
}

function sweptSpine(from:PathPoint,to:PathPoint,distance:number) {
  const yawDelta=angleDelta(from.yaw,to.yaw), travel=distance+Math.abs(yawDelta)*2.1
  if(travel<.015)return []
  const slices=Math.ceil(travel/.65)
  return Array.from({length:slices+1},(_,i)=>{
    const t=i/slices,yaw=from.yaw+yawDelta*t
    return {x:T.MathUtils.lerp(from.x,to.x,t),z:T.MathUtils.lerp(from.z,to.z,t),sin:Math.sin(yaw),cos:Math.cos(yaw)}
  })
}

export function createGrass(scene:T.Scene):{update(frame:RenderSceneFrame,dt:number):void;dispose():void} {
  const geometry=tuftGeometry(), material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const windTime={value:0}, tiles=new Map<string,GrassChunk|null>()
  const pose=new T.Object3D(), up=new T.Vector3(0,1,0), right=new T.Vector3(1,0,0), normal=new T.Vector3()
  const yaw=new T.Quaternion(), tip=new T.Quaternion(), color=new T.Color(), straw=new T.Color(0x8c7951)
  let previous:PathPoint|undefined,run:RenderSceneFrame['runId']|undefined
  let phase:RenderSceneFrame['phase']|undefined,snap:number|undefined

  material.onBeforeCompile=shader=>{
    shader.uniforms.grassTime=windTime
    shader.vertexShader=`uniform float grassTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float rise = normalize(instanceMatrix[1].xyz).y;
      float gust = sin(grassTime * 2.3 + root.x * 0.19 + root.y * 0.22);
      float ripple = sin(grassTime * 4.1 + root.x * 0.43 - root.y * 0.35);
      float flex = position.y * position.y * smoothstep(0.55, 0.90, rise);
      transformed.xz += flex * vec2(gust * 0.20 + ripple * 0.055, gust * 0.12);
    `)
  }

  function write(tile:GrassChunk,index:number) {
    const {mesh,chunk}=tile,t=tile.tufts[index]!
    const bent=t.crush*(2-t.crush), turn=t.yaw+angleDelta(t.yaw,t.lay)*bent
    normal.set(-t.slopeX,1,-t.slopeZ).normalize()
    pose.position.set(t.x,t.y-(t.masked?4:.025),t.z)
    pose.quaternion.setFromUnitVectors(up,normal)
      .multiply(yaw.setFromAxisAngle(up,turn))
      .multiply(tip.setFromAxisAngle(right,bent*1.35))
    pose.scale.set(t.width*(1+bent*.13),t.height*(1-bent*.25),t.width)
    pose.updateMatrix()
    mesh.setMatrixAt(index,pose.matrix)
    color.setHex(palettes[chunk.biome]??palettes[0]!).lerp(straw,bent*.92).multiplyScalar(t.shade*(1-bent*.22))
    mesh.setColorAt(index,color)
  }

  function upload(mesh:T.InstancedMesh) {
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }

  function createTile(chunk:ChunkView,obstacles:readonly WorldObject[]) {
    const tufts=scatter(chunk,obstacles)
    if(!tufts.length)return null
    const mesh=new T.InstancedMesh(geometry,material,tufts.length)
    mesh.name=`Grass ${chunk.id}`
    mesh.receiveShadow=true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const radius=chunk.sizeM*.5
    const relief=chunk.heights.reduce((highest,height)=>Math.max(highest,Math.abs(height)),0)
    mesh.boundingSphere=new T.Sphere(new T.Vector3(chunk.origin.x+radius,chunk.origin.y,chunk.origin.z+radius),Math.hypot(radius,radius,relief)+6)
    const tile:GrassChunk={chunk,mesh,tufts,settling:new Set(),bayKey:''}
    for(let i=0;i<tufts.length;i++)write(tile,i)
    mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
    upload(mesh)
    scene.add(mesh)
    return tile
  }

  function syncBays(tile:GrassChunk,bays:readonly WorldObject[]) {
    const nearby=bays.filter(b=>nearChunk(tile.chunk,b.pose.position.x,b.pose.position.z,10))
    const key=nearby.map(b=>`${b.id}:${b.pose.position.x}:${b.pose.position.z}:${b.pose.yaw}`).join('|')
    if(key===tile.bayKey)return false
    tile.bayKey=key
    const masks=nearby.map(b=>footprint(b,6.45,5.9))
    let changed=false
    for(let i=0;i<tile.tufts.length;i++) {
      const t=tile.tufts[i]!,masked=masks.some(mask=>mask(t.x,t.z))
      if(masked===t.masked)continue
      t.masked=masked
      write(tile,i)
      changed=true
    }
    return changed
  }

  function release(tile:GrassChunk|null) {
    if(!tile)return
    scene.remove(tile.mesh)
    tile.mesh.dispose()
  }

  function clear() {
    for(const tile of tiles.values())release(tile)
    tiles.clear()
  }

  function update(frame:RenderSceneFrame,dt:number) {
    if(run!==frame.runId)clear()
    if(run!==frame.runId||phase!==frame.phase||snap!==frame.cameraSnapId)previous=undefined
    run=frame.runId;phase=frame.phase;snap=frame.cameraSnapId
    if(phase==='garage'||run===null){clear();return}

    const step=phase==='paused'||phase==='perk'?0:Math.min(.1,Math.max(0,dt))
    windTime.value+=step
    const active=new Set(frame.chunks.map(c=>c.id))
    for(const [id,tile] of tiles)if(!active.has(id)){release(tile);tiles.delete(id)}
    const missing=frame.chunks.filter(c=>!tiles.has(c.id))
    if(missing.length) {
      const obstacles=frame.objects.filter(o=>o.kind==='tree'||o.kind==='deadTree'||o.kind==='building')
      for(const chunk of missing)tiles.set(chunk.id,createTile(chunk,obstacles))
    }

    const {pose:truck,velocity,vehicleId}=frame.truck
    const current={x:truck.position.x,z:truck.position.z,yaw:truck.yaw,speed:Math.hypot(velocity.x,velocity.z)}
    const from=previous
    previous=phase==='driving'||phase==='autoTravel'?current:undefined
    const distance=from?Math.hypot(current.x-from.x,current.z-from.z):0
    const spine=from&&previous&&distance<Math.min(14,3.8+Math.max(from.speed,current.speed)*.22)?sweptSpine(from,current,distance):[]
    const lay=from&&distance>.015?Math.atan2(current.x-from.x,current.z-from.z):current.yaw
    const halfWidth=vehicleId==='hauler'?1.62:1.48
    const bays=frame.objects.filter(o=>o.kind==='station')

    for(const tile of tiles.values()) {
      if(!tile)continue
      let dirty=syncBays(tile,bays)
      if(spine.length&&nearChunk(tile.chunk,current.x,current.z,distance+4)) {
        for(let i=0;i<tile.tufts.length;i++) {
          const t=tile.tufts[i]!
          if(t.masked||t.crush>0||Math.abs(t.x-current.x)>distance+4||Math.abs(t.z-current.z)>distance+4)continue
          for(const p of spine) {
            const dx=t.x-p.x,dz=t.z-p.z
            const forward=dx*p.sin+dz*p.cos,lateral=dx*p.cos-dz*p.sin
            const end=Math.max(0,Math.abs(forward)-1.75)
            if(lateral*lateral+end*end>halfWidth*halfWidth)continue
            t.crush=.32;t.lay=lay+(t.yaw/tau-.5)*.8
            tile.settling.add(i)
            if(step===0){write(tile,i);dirty=true}
            break
          }
        }
      }
      if(step>0)for(const i of tile.settling) {
        const t=tile.tufts[i]!
        t.crush=Math.min(1,t.crush+step*6)
        if(t.crush===1)tile.settling.delete(i)
        write(tile,i);dirty=true
      }
      if(dirty)upload(tile.mesh)
    }
  }

  function dispose() {
    clear()
    geometry.dispose()
    material.dispose()
  }

  return {update,dispose}
}
