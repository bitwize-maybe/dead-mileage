import * as T from 'three'
import type { ChunkView, Vec3 } from '../contracts'

export function groundTexture() {
  const n=64, data=new Uint8Array(n*n*4)
  let seed=812831
  for(let i=0;i<data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const v=213+(seed%43)
    data[i]=v; data[i+1]=v; data[i+2]=v; data[i+3]=255
  }
  const t=new T.DataTexture(data,n,n)
  t.magFilter=T.NearestFilter; t.minFilter=T.LinearMipmapLinearFilter; t.generateMipmaps=true
  t.wrapS=t.wrapT=T.RepeatWrapping; t.needsUpdate=true
  return t
}

const earth=[0x74795b,0x646e50,0x807b67,0x77776b,0x716e58]
export function chunkGeometry(chunk:ChunkView) {
  const xyz:number[]=[], colors:number[]=[], uv:number[]=[]
  const paint=new T.Color(), n=chunk.samplesPerSide, spacing=chunk.sizeM/(n-1)
  const point=(i:number,j:number):Vec3=>({x:chunk.origin.x+i*spacing,y:chunk.origin.y+(chunk.heights[i+j*n]??0),z:chunk.origin.z+j*spacing})
  function triangle(a:Vec3,b:Vec3,c:Vec3) {
    for(const v of [a,b,c]) { xyz.push(v.x,v.y,v.z); colors.push(paint.r,paint.g,paint.b); uv.push(v.x/5,v.z/5) }
  }
  for(let j=0;j<n-1;j++) for(let i=0;i<n-1;i++) {
    const a=point(i,j),b=point(i+1,j),c=point(i,j+1),d=point(i+1,j+1)
    const grain=Math.sin(a.x*.413+a.z*.217)*.045+Math.sin(a.x*.063-a.z*.096)*.09
    paint.setHex(earth[chunk.biome%earth.length]??earth[0]!).multiplyScalar(1+grain)
    triangle(a,c,b); triangle(b,c,d)
  }
  const edge=(row:ChunkView['road'][number],f:number,h:number):Vec3=>({x:row.left.x+(row.right.x-row.left.x)*f,y:row.left.y+(row.right.y-row.left.y)*f+h,z:row.left.z+(row.right.z-row.left.z)*f})
  for(let i=1;i<chunk.road.length;i++) {
    const a=chunk.road[i-1]!, b=chunk.road[i]!
    function strip(lo:number,hi:number,y:number,color:number,from=0,to=1) {
      const mix=(a:Vec3,b:Vec3,t:number):Vec3=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})
      const l=edge(a,lo,y),r=edge(a,hi,y),L=edge(b,lo,y),R=edge(b,hi,y)
      const p=mix(l,L,from),q=mix(r,R,from),s=mix(l,L,to),t=mix(r,R,to)
      paint.setHex(color); triangle(p,s,q); triangle(q,s,t)
    }
    strip(-.11,1.11,.025,0x817c68); strip(0,1,.065,0x484d4c)
    strip(.035,.045,.086,0xc1ba9f); strip(.955,.965,.086,0xc1ba9f)
    const z0=(a.left.z+a.right.z)*.5,z1=(b.left.z+b.right.z)*.5
    if(z1!==z0) for(let start=Math.floor(Math.min(z0,z1)/8)*8;start<Math.max(z0,z1);start+=8) {
      const t0=(start-z0)/(z1-z0),t1=(start+3-z0)/(z1-z0)
      const from=Math.max(0,Math.min(t0,t1)),to=Math.min(1,Math.max(t0,t1))
      if(from<to) strip(.491,.509,.09,0xccad65,from,to)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3)); g.setAttribute('color',new T.Float32BufferAttribute(colors,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.computeVertexNormals()
  return g
}
