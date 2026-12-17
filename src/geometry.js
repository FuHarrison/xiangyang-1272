import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const V = (x,y,z) => new T.Vector3(x,y,z)
let seed=1272
export function rnd(lo=0,hi=1) {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return lo+(hi-lo)*seed/4294967296
}
export function group(parent,x=0,y=0,z=0,ry=0) {
  const root=new T.Group()
  root.position.set(x,y,z)
  root.rotation.y=ry
  parent.add(root)
  return root
}
export function mesh(parent,geo,m,x=0,y=0,z=0) {
  const o=new T.Mesh(geo,m)
  o.position.set(x,y,z)
  o.castShadow=!m.transparent && !m.userData.noShadow
  o.receiveShadow=true
  parent.add(o)
  return o
}
const cache=new Map()
function cached(id,create) {
  if(!cache.has(id)) cache.set(id,create())
  return cache.get(id)
}
// Map long-grain timber along the length of each beam, including horizontal lintels.
export function box(p,m,x,y,z,w,h,d,edge=.018) {
  const radius=Math.min(edge,.28*Math.min(w,h,d))
  const geo=cached([w,h,d,radius,m.userData.tile,m.userData.timber].join('/'),()=>{
    const g=new RoundedBoxGeometry(w,h,d,1,radius)
    const {uv}=g.attributes
    const size=m.userData.tile||1
    const offset=rnd()
    for(let i=0;i<uv.count;i++){
      const face=Math.floor(i/(uv.count/3))
      const a=face===0?d:w, b=face===1?d:h
      let u=uv.getX(i)*a/size,v=uv.getY(i)*b/size
      if(m.userData.timber && a>b) [u,v]=[v,-u]
      uv.setXY(i,u+offset,v+offset)
    }
    return mergeVertices(g,1e-5)
  })
  return mesh(p,geo,m,x,y,z)
}
export function cylinder(p,m,x,y,z,r,h,rt=r,n=12) {
  const g=cached(['c',r,h,rt,n,m.userData.tile].join('/'),()=>{
    const geo=new T.CylinderGeometry(rt,r,h,n)
    if(m.map){
      const uv=geo.attributes.uv,scale=m.userData.tile||1
      for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*6.28*r/scale,uv.getY(j)*h/scale)
    }
    return geo
  })
  return mesh(p,g,m,x,y,z)
}
const up=V(0,1,0)
export function beam(p,m,a,b,r,rt=r,n=10) {
  const start=V(...a),end=V(...b)
  const delta=end.clone().sub(start)
  const o=cylinder(p,m,...start.lerp(end,.5).toArray(),r,delta.length(),rt,n)
  o.quaternion.setFromUnitVectors(up,delta.normalize())
  return o
}
export function ring(p,m,x,y,z,r,t,vertical=false,n=24) {
  const g=cached('r'+[r,t,n],()=>new T.TorusGeometry(r,t,6,n))
  const o=mesh(p,g,m,x,y,z)
  if(!vertical)o.rotation.x=Math.PI/2
  return o
}
export function lathe(p,m,x,y,z,points,n=32){
  return mesh(p,new T.LatheGeometry(points.map(v=>new T.Vector2(...v)),n),m,x,y,z)
}
export function curve(p,m,pts,r,n=12){
  const g=new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),n,r,6)
  return mesh(p,g,m)
}
export function patch(nx,ny,fn) {
  const g=new T.PlaneGeometry(1,1,nx,ny)
  const {position,uv}=g.attributes
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    const [x,y,z,s=u,t=v]=fn(u,v)
    position.setXYZ(i,x,y,z)
    uv.setXY(i,s,t)
  }
  g.computeVertexNormals()
  return g
}
// Static model compiler. Reused parts share one instance buffer. Unique shapes
// (arches, woven fibres, roof surfaces) share material batches instead.
// Keep one indexed draw per material. Order large opaque batches along
// the street so each camera can skip out-of-view runs at both ends.
function staticMesh(parent,parts,material){
  const total=parts.reduce((n,g)=>n+g.index.count,0)
  if(total<24000||parts.length<4||material.transparent)
    return mesh(parent,mergeGeometries(parts),material)
  for(const part of parts)part.computeBoundingBox()
  const center=g=>g.boundingBox.min.z+g.boundingBox.max.z
  parts.sort((a,b)=>center(a)-center(b))
  const runs=[]
  let offset=0
  for(const part of parts){
    const bin=Math.floor(center(part)/6)
    if(runs.at(-1)?.bin!==bin)runs.push({bin,start:offset,box:new T.Box3()})
    const run=runs.at(-1)
    run.box.union(part.boundingBox)
    offset+=part.index.count
    run.end=offset
  }
  for(const run of runs)run.box.expandByScalar(.08)
  const geo=mergeGeometries(parts),object=mesh(parent,geo,material)
  if(runs.length<2)return object
  const clip=new T.Matrix4(),frustum=new T.Frustum()
  object.onBeforeRender=(renderer,scene,camera)=>{
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip.multiply(object.matrixWorld))
    let first=0,last=runs.length-1
    while(first<=last&&!frustum.intersectsBox(runs[first].box))first++
    while(last>=first&&!frustum.intersectsBox(runs[last].box))last--
    if(first>last)geo.setDrawRange(0,0)
    else geo.setDrawRange(runs[first].start,runs[last].end-runs[first].start)
  }
  // The static shadow bake must always see every caster, even off screen.
  object.onAfterRender=()=>geo.setDrawRange(0,Infinity)
  return object
}

export function batch(source,scene){
  source.updateMatrixWorld(true)
  const byMat=new Map()
  source.traverse(o=>{
    if(!o.isMesh)return
    if(!byMat.has(o.material))byMat.set(o.material,new Map())
    const geometries=byMat.get(o.material)
    if(!geometries.has(o.geometry))geometries.set(o.geometry,[])
    geometries.get(o.geometry).push(o)
  })
  // Objects smaller than the shadow texel or reflected ripple width are
  // visible at full detail only to the main camera. The larger supporting
  // surfaces provide their silhouettes to the other two passes.
  function microDetail(geo){
    const p=geo?.parameters
    return geo?.type==='TorusGeometry'
      || (geo?.type==='CylinderGeometry' && Math.max(p.radiusTop,p.radiusBottom)<.043)
      || (geo?.type==='RoundedBoxGeometry' && Math.min(p.width,p.height,p.depth)<.032)
  }
  function optimize(o,geo){
    if(o.material.userData.fine || microDetail(geo)){
      o.layers.set(1)
      o.castShadow=false
    }
  }
  for(const [m,sets] of byMat){
    const singles=[],fine=[]
    for(const [geo,list] of sets){
      // A handful of low-poly pegs or rafters cost more as separate draws
      // than when folded into the material's existing static vertex buffer.
      const repeated=list.length>=5
      const vertices=(geo.index?.count ?? geo.attributes.position.count)*list.length
      if(repeated && (sets.size===1 || vertices>=5400)){
        const item=new T.InstancedMesh(geo,m,list.length)
        list.forEach((o,i)=>item.setMatrixAt(i,o.matrixWorld))
        item.castShadow=list[0].castShadow
        item.receiveShadow=true
        optimize(item,geo)
        scene.add(item)
      }else for(const o of list){
        const g=geo.clone()
        if(!g.index){
          const n=g.attributes.position.count
          g.setIndex(new T.BufferAttribute(Uint32Array.from({length:n},(_,i)=>i),1))
        }
        g.applyMatrix4(o.matrixWorld)
        // Keep thin unique rafters out of the shadow and reflection passes too.
        const r=geo.parameters
        const small=geo.type==='CylinderGeometry' && Math.max(r.radiusTop,r.radiusBottom)<.043
        if(small || (repeated && microDetail(geo)))fine.push(g)
        else singles.push(g)
      }
    }
    if(fine.length){
      const trim=staticMesh(scene,fine,m)
      trim.layers.set(1)
      trim.castShadow=false
    }
    if(singles.length)optimize(staticMesh(scene,singles,m))
  }
  cache.clear()
}
