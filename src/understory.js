import * as T from 'three'
import {wind,windGLSL} from './wind.js'
import {chipped} from './terrain.js'
import {randomSequence} from './tree.js'
import {V} from './geometry.js'

const {sin,cos,PI}=Math
const tau=2*PI

// Batched ribbons with a fixed root and a flexible tip. A single buffer per
// block covers sedges, split fronds and the branching leaves of small ferns.
function shoots(scene,street,random,z0){
  const positions=[],colors=[],index=[],flex=[]
  const palette=[0x646b30,0x777936,0x505524,0x404b24,0x9b863f,0x687838].map(x=>new T.Color(x))
  function leaf(origin,delta,width,bow,shade,phase,sections=4,base=0){
    const side=V(-delta.z,0,delta.x).normalize()
    const point=origin.clone()
    for(let i=0;i<=sections;i++){
      const f=i/sections,taper=(.61+.4*sin(PI*f))*(1.-f*f)
      const center=point.copy(origin).addScaledVector(delta,f)
      center.y+=bow*4*f*(1-f)
      for(const s of [-1,1]){
        const offset=s*width*taper
        positions.push(center.x+side.x*offset,center.y+offset*.25,center.z+side.z*offset)
        flex.push(base+(1-base)*f*f,phase)
        const b=(.31+.82*f+.14*s)*(1+.3*base)
        colors.push(shade.r*b,shade.g*b,shade.b*b)
      }
      const n=positions.length/3
      if(i)index.push(n-4,n-3,n-2,n-2,n-3,n-1)
    }
  }
  function clump(x,z,h,fern){
    const phase=random(0,6.28)
    for(let j=0;j<(fern?8:14);j++){
      const ox=x+random(-.031,.031),oz=z+random(-.037,.037)
      const base=V(ox,street.elevation(ox,oz)-.008,oz)
      const a=j*2.399+phase,l=h*random(.47,1.23)
      const span=l*random(.21,.92)
      const stem=V(span*sin(a),l*random(.23,1.),span*cos(a))
      const green=palette[Math.floor(random(0,6))]
      leaf(base,stem,fern?.0026:random(.0021,.0064),.24*l,green,phase)
      if(!fern)continue
      for(let k=2;k<9;k++){
        const t=k*.11,origin=base.clone().addScaledVector(stem,t)
        origin.y+=.96*l*t*(1-t)
        for(const s of [-1,1]){
          const dir=a+s*1.14,length=l*(1.-t)*.31
          leaf(origin,V(sin(dir)*length,.016,cos(dir)*length),.011*(1.-t*.7),.007,green,phase,2,t*t)
        }
      }
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<17;i++){
      const z=z0+random(0,6.95),edge=side<0&&z>-10.5?3.58:3.84
      const x=side*(edge-random(.018,.16))
      if(z>2.3||z< -27.9)continue
      clump(x,z,random(.08,.234),i%5===0)
    }
    for(let i=0;i<19;i++){
      const z=z0+random(0,6.98),x=side*random(2.19,3.27)
      if(street.seam(x,z)&&!street.pooled(x,z))clump(x,z,random(.04,.139),false)
    }
  }
  const geo=new T.BufferGeometry()
  for(const [key,data,size] of [['position',positions,3],['color',colors,3],['uv',flex,2]])
    geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
  geo.setIndex(index);geo.computeVertexNormals();geo.computeBoundingSphere()
  const grass=new T.Mesh(geo,bladeMaterial)
  grass.layers.set(1);grass.receiveShadow=true
  scene.add(grass)
  return grass
}
const bladeMaterial=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
bladeMaterial.onBeforeCompile=s=>{
  Object.assign(s.uniforms,wind.uniforms)
  s.vertexShader=windGLSL+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float w=sin(4.2*windFrame.w+uv.y)+.29*sin(9.4*windClock-uv.y);
    transformed.xz+=windFrame.xy*uv.x*(.003+.014*windFrame.z)*(.8+w);`)
}

export function understory(scene,street){
  const random=randomSequence(0x2375)
  const small=[]
  for(const start of [-28,-21,-14,-7,0])small.push(shoots(scene,street,random,start))
  const fragments=new T.InstancedMesh(chipped(43,0,.57),new T.MeshLambertMaterial(),1450)
  fragments.layers.set(1)
  fragments.receiveShadow=true
  const dummy=new T.Object3D(),tone=new T.Color()
  let count=0
  function piece(x,z,w,h,d,color,angle){
    dummy.position.set(x,street.elevation(x,z)+h*.21,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(random(-.13,.13),angle,random(-.13,.13))
    dummy.updateMatrix()
    fragments.setColorAt(count,tone.setHex(color).multiplyScalar(random(.61,1.31)))
    fragments.setMatrixAt(count++,dummy.matrix)
  }
  for(let j=0;j<84;j++){
    const x=(j%2?1:-1)*random(2.55,3.76),z=random(-27,2)
    for(let i=0;i<12;i++){
      const xx=x+random(-.21,.21),zz=z+random(-.36,.36)
      const chip=i===0&&j%3===0,twig=i===1&&j%2===0
      const size=chip?random(.041,.082):random(.003,.021)
      piece(xx,zz,twig?.004:size,chip?.011:twig?.005:size*.46,
        twig?.111:size*.72,chip?(j%2?0x515056:0x834d33):twig?0x51341c:0x716049,random(0,tau))
    }
  }
  for(let i=0;i<178;i++){
    const r=random(.18,.81),a=random(0,tau),s=random(.004,.019)
    piece(2.49+r*cos(a),-3.86+r*sin(a),s,s*.31,s*.83,i%4?0x241d19:0x968c78,a)
  }
  for(let i=0;i<230;i++){
    const x=random(-2.78,2.78),z=random(-26,1.4)
    if(street.seam(x,z)){
      const s=random(.007,.033)
      piece(x,z,s,s*.33,s*.61,street.pooled(x,z)?0x4f432e:0x6d695b,random(0,tau))
    }
  }
  fragments.count=count
  scene.add(fragments)
  return camera=>{
    for(const g of small){
      const distance=Math.abs(camera.position.z-g.geometry.boundingSphere.center.z)
      g.visible=distance<(g.visible?19:17)
    }
  }
}
