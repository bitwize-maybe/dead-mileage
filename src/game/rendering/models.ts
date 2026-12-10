import * as T from 'three'
import type { SceneFrame, VehicleId, WorldObject } from '../contracts'

const steel = 0x41494a, black = 0x212727, rust = 0xa65735, orange = 0xff8437, ivory = 0xe9dec2, yellow = 0xe9bf48, glass = 0x506c70
const primitives = { box: new T.BoxGeometry(), drum: new T.CylinderGeometry(.5,.5,1,10), spike: new T.ConeGeometry(.5,1,5) }

export class Model {
  private points: number[] = []
  private colors: number[] = []
  piece(shape: keyof typeof primitives, c: number, x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0) {
    const source = primitives[shape], pos = source.getAttribute('position'), idx = source.index!
    const transform = new T.Object3D()
    transform.position.set(x,y,z); transform.rotation.set(rx,ry,rz); transform.scale.set(w,h,d); transform.updateMatrix()
    const tint = new T.Color(c), vertex = new T.Vector3()
    for (let i=0;i<idx.count;i++) {
      vertex.fromBufferAttribute(pos,idx.getX(i)).applyMatrix4(transform.matrix)
      this.points.push(vertex.x,vertex.y,vertex.z); this.colors.push(tint.r,tint.g,tint.b)
    }
  }
  box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0) { this.piece('box',c,x,y,z,w,h,d,rx,ry,rz) }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3)); g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3)); g.computeVertexNormals()
    return g
  }
}

export function truckModel(parts:SceneFrame['truck']['parts'],vehicleId:VehicleId='pickup') {
  const m = new Model(), b = m.box.bind(m), levels:Record<string,number> = parts
  const tire = 1 + .045*(levels.tires || 0), lift = .035*(levels.suspension || 0)
  if(vehicleId!=='pickup'){
    const scout=vehicleId==='scout',body=scout?0x607a62:0x9a7045,roof=scout?0xc2c99e:0xc2ad87
    b(black,0,.62,0,1.8,.34,4.35);b(body,0,1.05,0,2.1,.72,4.55)
    b(body,0,1.52,scout?-.4:-.9,2,scout?.7:1.05,scout?2.45:2.9)
    b(glass,0,1.85,scout?.5:.2,1.8,.65,.95,-.15);b(roof,0,scout?2.24:2.55,-.65,2.06,.16,scout?2.7:3.3)
    if(!scout){b(body,0,2,-1.45,2,1.35,1.8);b(steel,0,2.7,-1.45,2.13,.14,1.9)}
    for(const s of [-1,1]){
      for(const z of [-1.52,1.5]){m.piece('drum',black,s*1.04,.52*tire,z,1.08*tire,.43,1.08*tire,0,0,Math.PI/2);m.piece('drum',0x867969,s*1.27,.52*tire,z,.53*tire,.045,.53*tire,0,0,Math.PI/2)}
      b(0xf8d997,s*.8,1.25,2.3,.46,.25,.07);b(0xc84935,s*.85,1.25,-2.3,.29,.21,.08)
      if(levels.armor)b(steel,s*1.09,1.2,.26,.12,.49,1.25)
    }
    b(levels.bumper?ivory:steel,0,.82,2.4,2.27,.25,.25);b(steel,0,.82,-2.4,2.18,.19,.2)
    if(levels.tank||levels.fuelTank)b(yellow,1.1,1.55,-1.25,.25,.8,.65)
    return m.build()
  }
  b(black,0,.62,0,1.8,.34,4.35); b(rust,0,1+lift,0,2.14,.6,4.65)
  b(0xbb6a40,0,1.34,1.52,2.18,.39,1.6,-.035); b(0xd79c65,-.66,1.56,1.56,.19,.035,1.42,-.035)
  b(glass,0,1.82,.29,1.93,.89,1.3,-.12); b(ivory,0,2.3,.19,2.1,.14,1.49)
  for(const s of [-1,1]) {
    b(rust,s*.94,1.86,-.34,.13,.86,.17); b(ivory,s*.94,1.86,.94,.085,.89,.1,-.19)
    b(rust,s*1.03,1.34,-1.47,.16,.5,1.6); b(steel,s*1.13,1.79,.72,.27,.15,.25)
    b(0xf8d997,s*.8,1.25,2.34,.46,.25,.07); b(0xc84935,s*.85,1.25,-2.36,.29,.21,.08)
    b(steel,s*1.02,1.43,-.1,.12,.08,.28)
    for(const z of [-1.52,1.5]) {
      m.piece('drum',black,s*1.04,.52*tire,z,1.08*tire,.43,1.08*tire,0,0,Math.PI/2)
      m.piece('drum',0x867969,s*1.27,.52*tire,z,.53*tire,.045,.53*tire,0,0,Math.PI/2)
    }
    if(levels.armor) b(steel,s*1.088,1.2,.26,.12,.49,1.25)
  }
  b(steel,0,1.14,-1.46,1.9,.12,1.64); b(rust,0,1.37,-2.26,2.03,.47,.14)
  b(black,0,1.25,2.335,.97,.34,.07); for(let i=-2;i<=2;i++) b(0x9a9682,i*.17,1.25,2.38,.05,.27,.045)
  b(levels.bumper?ivory:steel,0,.82,2.41,2.27,.25,.25); b(steel,0,.82,-2.41,2.18,.19,.2)
  m.piece('drum',black,-.45,1.38,-1.4,.98,.32,.98); m.piece('drum',steel,-.45,1.56,-1.4,.46,.06,.46)
  if(levels.tank || levels.fuelTank) { b(yellow,.49,1.59,-1.5,.48,.85,.66); b(steel,.49,1.59,-1.5,.51,.12,.69) }
  b(steel,0,2.41,-.24,1.45,.1,.24); for(const x of [-.54,-.22,.22,.54]) b(yellow,x,2.52,-.22,.21,.17,.19)
  return m.build()
}

export function objectModel(kind:WorldObject['kind']) {
  const m = new Model(), b=m.box.bind(m)
  switch(kind) {
    case 'walker': case 'runner': case 'brute': {
      const brute=kind==='brute', runner=kind==='runner', w=brute?1.55:1, h=brute?1.23:1, coat=brute?0x8e4936:runner?0xc0a341:0x75837b
      for(const s of [-1,1]) { b(black,s*.19*w,.45*h,s*.12,.24*w,.9*h,.3,s*.17); b(coat,s*.43*w,1.17*h,.23,.19*w,.67*h,.24,runner?-.88:-.49,0,s*.14) }
      b(coat,0,1.18*h,0,.71*w,.83*h,.43,runner?.31:.11); b(0xc0bb92,0,1.81*h,runner?.26:.12,.41*w,.45*h,.41); b(0x8a483b,0,1.76*h,runner?.47:.33,.33,.09,.04)
      break
    }
    case 'fuel': case 'repair': {
      const fuel=kind==='fuel', c=fuel?yellow:0x70ba76
      b(c,0,.62,0,fuel?.93:1.55,fuel?1.18:.81,.72); b(steel,0,fuel?1.38:1.15,0,.65,.13,.22)
      for(const s of [-1,1]) b(steel,s*.26,fuel?1.27:1.06,0,.13,.23,.22)
      if(fuel) { b(rust,-.32,1.23,.04,.22,.19,.34); for(const s of [-1,1]) b(0x9e752d,0,.63,s*.37,.12,.79,.035,0,0,.55) }
      else for(const s of [-1,1]) { b(ivory,0,.62,s*.37,.17,.53,.035); b(ivory,0,.62,s*.38,.55,.16,.035) }
      break
    }
    case 'wreck':
      b(rust,0,.63,0,1.98,.65,4.1,.045); b(steel,-.1,1.18,-.34,1.65,.71,1.86,.13,0,.12); b(0x935736,-.15,1.56,-.44,1.72,.12,1.76,.13,0,.12)
      for(const s of [-1,1]) for(const z of [-1.27,1.24]) m.piece('drum',black,s*.93,.37,z,.79,.26,.79,0,0,1.57)
      break
    case 'barrier': {
      const brickColors = [0x9d4535, 0xbc5b42, 0x803c32, 0xcb7050, 0xa34d3c]
      const mortar = 0x948677
      for (let course=0;course<3;course++) {
        const count = 5-course, y = .125+course*.27, depth = .49-course*.06
        if (course>0) b(mortar,0,y-.135,0,count*.65-.11,.037,depth*2-.06)
        for (const side of [-1,1]) {
          for (let brick=0;brick<count;brick++) {
            const x = (brick-(count-1)/2)*.66
            const color = brickColors[(brick+2*course+(side>0?1:0))%brickColors.length]
            b(color,x,y,side*(depth/2+.015),.63,.25,depth)
          }
        }
      }
      b(0xb65a43,-.44,.925,-.1,.64,.24,.46,.08,.23,-.16)
      b(0x924234,.24,.98,.08,.52,.24,.4,-.14,-.27,.22)
      b(0xc87352,-1.15,.38,.31,.29,.21,.36,.19,-.25,-.2)
      b(0xa34d3c,1.19,.4,-.25,.36,.23,.39,-.21,.36,.16)
      break
    }
    case 'tree':
      m.piece('spike',0x625746,0,1.7,0,.76,3.4,.76)
      m.piece('spike',0x566749,0,2.85,0,3.4,2.5,3.15)
      m.piece('spike',0x667750,.08,3.87,-.1,2.6,2.25,2.45,0,.45)
      break
    case 'deadTree':
      m.piece('spike',0x625746,0,2.5,0,.73,5,.79,0,0,.06); for(const s of [-1,1]) { b(0x655b49,s*.49,2.77,s*.12,.19,1.92,.22,.28,0,-s*.55); b(0x645b48,s*.89,3.53,s*.31,.11,1.25,.13,-.39,0,s*.19) }
      break
    case 'building':
      b(0x727d73,0,2.28,0,6.3,4.56,9.3); b(steel,0,4.7,0,6.6,.33,9.65); b(0x424a48,0,1.47,-4.68,3.8,2.94,.08)
      for(let z=-4;z<=4;z+=.75) for(const s of [-1,1]) b(0x505c55,s*3.17,2.15,z,.08,4.3,.11)
      b(0x929382,-1.35,5.08,.7,1.8,.54,2.3); m.piece('drum',rust,1.86,5.9,3,.55,2.3,.55); break
    case 'station': case 'gate': {
      const gate=kind==='gate', w=gate?8:4.7
      if(!gate) { b(0xa6a692,0,.04,0,11,.16,10); b(steel,-3.9,.91,-1,1,1.68,1.17); b(orange,-3.9,1.91,-1,1.17,.82,1.18); b(black,-3.9,1.97,-.39,.79,.34,.05) }
      for(const s of [-1,1]) { b(steel,s*w,2.6,-3.2,.39,5.2,.5); b(yellow,s*w,.75,-3.2,.52,1.5,.6); b(ivory,s*w,4.63,-3,.97,.3,.43) }
      b(gate?orange:rust,0,5.12,-3.2,w*2+1,.78,gate?.77:2.9); for(let i=-3;i<=3;i++) b(i%2?ivory:black,i*.63,5.13,-3.2+(gate?.4:1.46),.33,.53,.05,0,0,-.33); break
    }
  }
  return m.build()
}

export function garageModel() {
  const m=new Model(), b=m.box.bind(m)
  b(0x535951,0,-.35,0,90,.5,90); b(0x74776c,0,-.08,0,8,.14,9)
  for(const s of [-1,1]) { b(0xc5ac69,s*3.15,.004,0,.11,.015,8); for(let z=-4;z<=4;z++) b(z%2?yellow:black,s*3.76,.005,z,.46,.02,.72,0,.35) }
  for(let i=-12;i<=12;i++) { b(0x3e4541,i*2,.002,-7,.025,.02,6); b(0x3f4540,-11,.002,i*2,12,.02,.025) }
  for(let i=0;i<3;i++) { const x=-7-i*2.7,z=4+i*.5; b(i===1?rust:0x58675e,x,1.3,z,2.55,2.6,6); for(let j=0;j<12;j++) b(steel,x+1.29,1.3,z-2.7+j*.49,.04,2.43,.07) }
  for(const x of [-8,-2,4,10]) { b(steel,x,2.6,8,.22,5.2,.22); b(0xa2a28f,x,4.7,8,2.3,.14,.21); b(ivory,x,4.58,7.99,1.9,.09,.24) }
  b(steel,0,4.86,8,26,.17,.22); b(rust,0,3.97,8,26,.18,.2)
  for(let i=0;i<4;i++){ const x=5+i%2,z=4+Math.floor(i/2); m.piece('drum',rust,x,.67,z,.87,1.34,.87); m.piece('drum',ivory,x,.82,z,.89,.18,.89) }
  return m.build()
}
