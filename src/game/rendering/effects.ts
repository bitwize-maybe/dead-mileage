import * as T from 'three'
import type {GameEvent, Vec3} from '../contracts'

type Mesh = T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
type Visual = Mesh | T.Sprite
type Animate<V extends Visual> = (visual:V, progress:number, age:number)=>void
type FlameTarget = {from:Vec3; to:Vec3; reachSquared:number}

const trailDuration=2.5
const flameDirections=12, particlesPerJet=7

function makeTexture(width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void) {
  if(typeof document==='undefined') return undefined
  const canvas=document.createElement('canvas')
  canvas.width=width; canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx) return undefined
  paint(ctx)
  return new T.CanvasTexture(canvas)
}

export function createWeaponEffects(scene:T.Scene):{update(events:readonly GameEvent[],dt:number,frozen:boolean):void;breakTrail():void;reset():void;dispose():void} {
  const group=new T.Group()
  scene.add(group)
  const streak=new T.BoxGeometry(), flare=new T.IcosahedronGeometry(1,0)
  const ring=new T.RingGeometry(.89,1,48), tongue=new T.ConeGeometry(1,1,6)
  const tickers:((dt:number)=>void)[]=[], clearPools:(()=>void)[]=[], materials:T.Material[]=[]
  const vector=(v:Vec3)=>new T.Vector3(v.x,v.y,v.z)
  const zAxis=new T.Vector3(0,0,1), span=new T.Vector3()
  const previousWheels=[new T.Vector3(),new T.Vector3()] as const
  let time=0, lastWheelTime=-Infinity, disposed=false

  function pool<V extends Visual>(capacity:number,create:()=>V) {
    const slots=Array.from({length:capacity},()=>{
      const visual=create()
      visual.visible=false
      group.add(visual)
      materials.push(visual.material)
      return {visual,age:0,duration:1,animate:null as Animate<V>|null}
    })
    let cursor=0
    clearPools.push(()=>{
      cursor=0
      for(const slot of slots) {
        slot.visual.visible=false
        slot.age=0; slot.animate=null
      }
    })
    tickers.push(dt=>{
      for(const slot of slots) {
        if(!slot.animate) continue
        slot.age+=dt
        if(slot.age>=slot.duration) {
          slot.visual.visible=false
          slot.animate=null
        } else slot.animate(slot.visual,slot.age/slot.duration,slot.age)
      }
    })
    return (duration:number,animate:Animate<V>)=>{
      const slot=slots[cursor]!
      cursor=(cursor+1)%capacity
      slot.age=0; slot.duration=duration; slot.animate=animate
      slot.visual.visible=true
      animate(slot.visual,0,0)
      return slot.visual
    }
  }

  const meshes=(geometry:T.BufferGeometry,capacity:number,side:T.Side=T.FrontSide)=>pool(capacity,()=>new T.Mesh(geometry,
    new T.MeshBasicMaterial({side,transparent:true,depthWrite:false,toneMapped:false})))
  const tracers=meshes(streak,12), drones=meshes(flare,24), bolts=meshes(streak,96)
  const waves=meshes(ring,12,T.DoubleSide), fire=meshes(flare,flameDirections*particlesPerJet)
  const wheelFlames=meshes(tongue,56), wheelStrips=meshes(streak,32)
  const critTexture=makeTexture(256,96,ctx=>{
    ctx.font='italic 900 68px Impact, "Arial Black", sans-serif'
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round'
    ctx.strokeStyle='#321907'; ctx.lineWidth=13; ctx.strokeText('CRIT!',128,52)
    ctx.fillStyle='#ffdc5f'; ctx.fillText('CRIT!',128,52)
  })
  const cloudTexture=makeTexture(64,64,ctx=>{
    const gradient=ctx.createRadialGradient(28,27,3,32,32,31)
    gradient.addColorStop(0,'rgba(226,255,124,0.94)')
    gradient.addColorStop(.42,'rgba(153,205,47,0.8)')
    gradient.addColorStop(.73,'rgba(76,120,23,0.45)')
    gradient.addColorStop(1,'rgba(48,72,17,0)')
    ctx.fillStyle=gradient; ctx.fillRect(0,0,64,64)
  })
  const sprites=(map:T.Texture|undefined,capacity:number,depthTest:boolean)=>map&&pool(capacity,()=>new T.Sprite(
    new T.SpriteMaterial({map,depthTest,transparent:true,depthWrite:false,toneMapped:false})))
  const labels=sprites(critTexture,20,false), clouds=sprites(cloudTexture,84,true)

  function segment(mesh:Mesh,start:T.Vector3,end:T.Vector3,width:number,height=width) {
    span.subVectors(end,start)
    const length=span.length()
    mesh.position.copy(start).lerp(end,.5)
    mesh.scale.set(width,height,length)
    if(length>0) mesh.quaternion.setFromUnitVectors(zAxis,span.multiplyScalar(1/length))
  }

  function gun(from:T.Vector3,to:T.Vector3) {
    const start=new T.Vector3(), end=new T.Vector3(), distance=from.distanceTo(to)
    const travel=T.MathUtils.clamp(distance/125,.035,.16), tail=Math.min(1,3.8/Math.max(.1,distance))
    tracers(travel+.065,(mesh,_,age)=>{
      const head=Math.min(1,.13+age/travel)
      start.copy(from).lerp(to,Math.max(0,head-tail))
      end.copy(from).lerp(to,head)
      segment(mesh,start,end,.13)
      mesh.material.opacity=age<travel?1:1-(age-travel)/.065
    }).material.color.setHex(0xffe6a3)
  }

  function drone(from:T.Vector3,to:T.Vector3) {
    const duration=T.MathUtils.clamp(from.distanceTo(to)/56,.12,.43)
    for(let i=0;i<3;i++) {
      const delay=i*.046
      drones(duration+delay,(mesh,_,age)=>{
        const t=T.MathUtils.clamp((age-delay)/duration,0,1), size=(.32-i*.069)*(1-.5*t)
        mesh.position.copy(from).lerp(to,t)
        mesh.position.y+=Math.sin(t*Math.PI)*1.7
        mesh.rotation.set(age*8,age*11,0)
        mesh.scale.setScalar(size)
        mesh.material.opacity=age<delay?0:(1-i*.22)*(1-.36*t)
      }).material.color.setHex(i===0?0xc1ffff:0x41c7ec)
    }
  }

  function lightning(from:T.Vector3,to:T.Vector3) {
    const distance=from.distanceTo(to), count=Math.ceil(T.MathUtils.clamp(distance/1.4,4,8))
    const angle=Math.atan2(to.x-from.x,to.z-from.z), spread=Math.min(.68,distance*.13)
    let start=from
    for(let i=1;i<=count;i++) {
      const end=from.clone().lerp(to,i/count)
      if(i<count) {
        const offset=(i%2===0?1:-1)*spread
        end.x+=Math.cos(angle)*offset; end.z-=Math.sin(angle)*offset
        end.y+=Math.sin(i*3.9)*spread
      }
      const mesh=bolts(.23,(mesh,t)=>{
        const width=(1-.7*t)*(.12+.065*Math.sin(t*35+i*1.6))
        mesh.scale.x=width; mesh.scale.y=width
        mesh.material.opacity=1-t*t
      })
      mesh.material.color.setHex(i%2===0?0xe5f8ff:0x9caaff)
      segment(mesh,start,end,.15)
      start=end
    }
  }

  function shockwave(from:Vec3) {
    for(let i=0;i<2;i++) {
      const delay=i*.085
      const mesh=waves(.55+delay,(mesh,_,age)=>{
        const t=Math.max(0,(age-delay)/.55)
        mesh.scale.setScalar(1.1+13.2*t)
        mesh.material.opacity=age<delay?0:(i===0?.85:.45)*(1-t)
      })
      mesh.rotation.x=-Math.PI/2
      mesh.position.set(from.x,from.y+.36+i*.04,from.z)
      mesh.material.color.setHex(i===0?0x9ffff4:0xf0fffb)
    }
  }

  function flameJet(from:T.Vector3,to:T.Vector3) {
    const angle=Math.atan2(to.x-from.x,to.z-from.z)
    for(let i=0;i<particlesPerJet;i++) {
      const delay=Math.max(0,i-2)*.022, drift=Math.sin(i*2.7), reach=1-i*.071
      const start=.28-i*.025
      fire(.26+delay,(mesh,_,age)=>{
        const t=Math.max(0,(age-delay)/.26), distance=reach*Math.min(1,start+t*1.3)
        const width=(.3+.82*t)*(1-i*.053)
        mesh.position.copy(from).lerp(to,distance)
        mesh.position.x+=Math.cos(angle)*drift*t*.87; mesh.position.z-=Math.sin(angle)*drift*t*.87
        mesh.position.y+=t*t*.87
        mesh.rotation.set(t*3,angle+t*2,drift)
        mesh.scale.set(width,width*.86,width*1.75)
        mesh.material.opacity=age<delay?0:1-t*t
      }).material.color.setHex(i%3===0?0xffdb70:i%3===1?0xff932d:0xf74b19)
    }
  }

  function infection(at:Vec3) {
    const rotation=Math.random()*Math.PI*2
    for(let i=0;i<9;i++) {
      const angle=rotation+i*2.4, radius=1.2+(i%4)*1.15
      clouds?.(1.18+i*.06,(sprite,t)=>{
        const spread=.14+.9*t, lift=t*(.6+(i%3)*.65), size=(1.15+(i%3)*.39)*(1+1.35*t)
        sprite.position.set(at.x+Math.cos(angle)*radius*spread,at.y+.8+lift,at.z+Math.sin(angle)*radius*spread)
        sprite.scale.set(size,size*.85,1)
        sprite.material.opacity=.85*(1-t*t)
      })
    }
  }

  function critical(at:Vec3,strength:number) {
    const weight=1+Math.min(1,Math.max(0,strength)/140)*.28
    labels?.(.82,(sprite,t)=>{
      const size=(1+.2*Math.sin(Math.min(1,t*4)*Math.PI))*weight
      sprite.position.set(at.x,at.y+2.35+2.5*t,at.z)
      sprite.scale.set(3.35*size,1.26*size,1)
      sprite.material.opacity=Math.min(1,(1-t)*2.8)
      sprite.renderOrder=10
    })
  }

  function wheelFire(at:T.Vector3,phase:number) {
    for(let i=0;i<2;i++) {
      const mesh=wheelFlames(trailDuration,(mesh,t,age)=>{
        const height=(i===0?1.13:.76)*(.85+.15*Math.sin(age*19+phase+i))*(1-.82*t)
        const width=(i===0?.41:.25)*(1-.65*t)
        mesh.position.set(at.x,at.y+.04+height*.48,at.z)
        mesh.rotation.set(.13*Math.sin(age*12+phase),phase,0)
        mesh.scale.set(width,height,width)
        mesh.material.opacity=(i===0?.95:.87)*(1-t*t)
      })
      mesh.material.color.setHex(i===0?0xf9611d:0xffbb39)
    }
  }

  function trail(wheels:readonly [Vec3,Vec3]) {
    for(const i of [0,1] as const) {
      const at=vector(wheels[i]), previous=previousWheels[i], distance=previous.distanceTo(at)
      if(time-lastWheelTime<.55&&distance>.2&&distance<13) {
        const strip=wheelStrips(trailDuration,(mesh,t)=>{
          mesh.material.opacity=.72*(1-t*t)
        })
        segment(strip,previous,at,.54,.11)
        strip.position.y+=.075
        strip.material.color.setHex(0xe7531a)
        if(distance>2.5) wheelFire(previous.clone().lerp(at,.5),at.z*.7+i)
      }
      wheelFire(at,at.x+at.z*.7+i)
      previous.copy(at)
    }
    lastWheelTime=time
  }

  function update(events:readonly GameEvent[],dt:number,frozen:boolean) {
    if(disposed) return
    if(!frozen) {
      const elapsed=Math.max(0,dt)
      time+=elapsed
      for(const tick of tickers) tick(elapsed)
    }
    let flames:FlameTarget[]|undefined
    for(const event of events) {
      if(event.kind!=='perkFx') continue
      if(event.perkId==='critical-hit'&&event.at) {critical(event.at,event.strength??0); continue}
      if(event.perkId==='trail-ground'&&event.wheels) {trail(event.wheels); continue}
      if(event.perkId==='shock-wave'&&event.at) {shockwave(event.at); continue}
      if(event.perkId==='infection'&&event.at) {infection(event.at); continue}
      if(!event.attack) continue
      const {from,to}=event.attack
      switch(event.perkId) {
        case 'gun': gun(vector(from),vector(to)); break
        case 'drone': drone(vector(from),vector(to)); break
        case 'chain': lightning(vector(from),vector(to)); break
        case 'flame': {
          const dx=to.x-from.x, dz=to.z-from.z, reachSquared=dx*dx+dz*dz
          const angle=Math.atan2(dx,dz)
          const direction=(Math.round(angle*flameDirections/(2*Math.PI))+flameDirections)%flameDirections
          flames??=[]
          const current=flames[direction]
          if(!current||reachSquared>current.reachSquared) flames[direction]={from,to,reachSquared}
          break
        }
      }
    }
    flames?.forEach(({from,to})=>flameJet(vector(from),vector(to)))
  }

  function breakTrail() {
    lastWheelTime=-Infinity
  }

  function reset() {
    if(disposed) return
    for(const clear of clearPools) clear()
    time=0; lastWheelTime=-Infinity
  }

  function dispose() {
    if(disposed) return
    disposed=true
    scene.remove(group)
    for(const material of materials) material.dispose()
    for(const geometry of [streak,flare,ring,tongue]) geometry.dispose()
    critTexture?.dispose(); cloudTexture?.dispose()
    group.clear()
    tickers.length=0; clearPools.length=0; materials.length=0
  }

  return {update,breakTrail,reset,dispose}
}
