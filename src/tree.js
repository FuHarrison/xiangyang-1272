import {detachedBlade} from './leafDetail.js'
import * as T from 'three'
import {group,mesh,V,batch} from './geometry.js'
import {chipped} from './terrain.js'
import {animateTree} from './treeWind.js'

export const elmSite={x:-3.49,z:-26.36,clearance:.63}
export const tallowSite={x:3.49,z:-21.94}
// The tallow grows out from under the eaves toward the light. The long
// lateral fork is deliberately sparse to leave the gate silhouette open.
const tallowLimbs=[
  [[0,-.08,0,.224],[.028,.34,-.03,.156],[-.09,.88,-.073,.129],[-.32,1.38,-.016,.112],
    [-.39,1.86,.048,.096],[-.59,2.24,.012,.077],[-.69,2.9,-.1,.059],
    [-.92,3.38,-.195,.041],[-.88,3.82,-.29,.028],[-1.04,4.12,-.27,.009]],
  [[-.36,1.69,.024,.087],[-.69,2.01,.11,.074],[-1.21,2.21,.35,.059],[-1.45,2.59,.49,.043],
    [-1.89,2.7,.47,.023],[-2.12,2.98,.41,.008]],
  [[-.6,2.35,-.018,.06],[-.39,2.8,.18,.051],[-.45,3.14,.54,.035],[-.29,3.46,.81,.019],[-.35,3.86,.97,.007]],
  [[-.7,2.94,-.13,.052],[-1.12,3.15,-.41,.039],[-1.54,3.52,-.5,.029],[-1.87,3.63,-.66,.008]],
  [[-.35,1.61,.02,.067],[-.33,2.03,-.45,.048],[-.12,2.53,-.86,.035],[-.28,2.95,-1.18,.015],[-.19,3.24,-1.36,.007]],
  [[-1.16,2.18,.34,.041],[-1.02,2.62,.67,.028],[-1.22,2.94,.99,.018],[-1.31,3.1,1.36,.007]]
]
const TAU=Math.PI*2
const {sin,cos,pow}=Math
const up=V(0,1,0)
const mix=T.MathUtils.lerp
// Positions relative to the root collar. Branches clear the tiled roofs on
// the left and reach over the lane, outside the central arch silhouette.
const scaffold=[
  [[0,-.09,0,.417],[-.036,.23,.027,.317],[-.115,.88,.077,.237],[-.117,1.57,.035,.219],
    [.007,2.03,.078,.238],[.28,2.41,.142,.178],[.37,2.97,.16,.148],
    [.19,3.55,-.013,.123],[.141,4.29,.09,.099],[.35,4.86,.15,.076],[.27,5.59,.35,.045],[.47,6.26,.28,.014]],
  [[-.041,1.88,.046,.177],[-.23,2.41,.016,.149],[-.38,3.04,.067,.117],[-.72,3.64,-.16,.096],
    [-1.13,3.92,-.46,.068],[-1.44,4.18,-.6,.041],[-1.72,4.71,-.56,.017]],
  [[.21,2.34,.12,.129],[.67,2.76,.19,.111],[.96,2.97,.39,.084],[1.46,3.16,.58,.058],
    [1.72,3.46,.72,.045],[2.16,3.67,.77,.022]],
  [[.35,3.03,.14,.104],[.65,3.52,-.17,.089],[1.04,3.77,-.44,.066],[1.24,4.22,-.62,.052],
    [1.67,4.57,-.76,.038],[1.92,4.7,-.77,.009]],
  [[.21,3.5,.02,.087],[.18,3.91,.55,.072],[-.07,4.17,1.0,.053],[-.02,4.67,1.37,.039],[-.38,4.96,1.7,.011]],
  [[-.61,3.51,-.08,.076],[-.64,4.13,.29,.062],[-.88,4.74,.52,.049],[-1.23,5.18,.74,.033],[-1.47,5.27,.93,.011]],
  [[.12,4.14,.06,.073],[-.32,4.65,-.17,.056],[-.46,5.12,-.37,.043],[-.44,5.76,-.43,.025],[-.81,6.14,-.58,.01]],
  [[.3,4.75,.12,.056],[.8,5.15,.22,.044],[1.19,5.29,.58,.035],[1.52,5.72,.81,.023],[1.79,5.83,.76,.009]]
]

export function randomSequence(n=0x1272fab){
  return (a=0,b=1)=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0
    return mix(a,b,n/4294967296)
  }
}

// All tapering sweeps share one indexed buffer. Transport the cross-section
// frame between rings to avoid twisting the grain at elbows.
function growWood(random){
  const positions=[],tex=[],colors=[],flex=[],indices=[],twigs=[]
  function limb(nodes,sides,steps,baseFlex,tipFlex){
    const curve=new T.CatmullRomCurve3(nodes.map(([x,y,z])=>V(x,y,z)))
    const triangles=sides===3?twigs:indices
    const shift=random(),phase=random(0,TAU)
    let distance=0,prev,axis=V(0,0,1)
    const at=t=>curve.getPoint(t)
    const radius=t=>{
      const s=t*(nodes.length-1),i=Math.min(nodes.length-2,Math.floor(s))
      return mix(nodes[i][3],nodes[i+1][3],s-i)
    }
    const bend=t=>mix(baseFlex,tipFlex,t*t*.68+t*.32)
    const turns=Math.max(.055,Math.round(nodes[0][3]*5.8)||nodes[0][3]*5.8)
    for(let k=0;k<=steps;k++){
      const t=k/steps,p=at(t),tangent=curve.getTangent(t)
      if(prev)distance+=p.distanceTo(prev)
      prev=p
      if(Math.abs(tangent.dot(axis))>.998)axis=V(1,0,0)
      const xAxis=V().crossVectors(tangent,axis).normalize()
      axis=V().crossVectors(xAxis,tangent).normalize()
      const r=radius(t)
      for(let j=0;j<=sides;j++){
        const u=j/sides,a=u*TAU
        const flute=sin(a*7+phase+distance*1.41)+.54*cos(a*13-1.17*distance+phase)
        const d=r*(1+.078*flute+.048*cos(3*a+distance*3.1))
        const q=p.clone().addScaledVector(xAxis,d*cos(a)).addScaledVector(axis,d*sin(a))
        const stain=T.MathUtils.clamp((.8+.1*flute)*(.54+.46*T.MathUtils.smoothstep(q.y,0,.85)),.24,1.2)
        positions.push(q.x,q.y,q.z);tex.push(u*turns+shift,distance*.91+phase)
        colors.push(stain,stain*.945,stain*.83);flex.push(bend(t),0)
        const b=positions.length/3-1
        if(k&&j)triangles.push(b-sides-2,b-1,b,b-sides-2,b,b-sides-1)
      }
    }
    return {at,bend,radius}
  }
  function geometry(){
    const g=new T.BufferGeometry()
    for(const [name,values,size] of [['position',positions,3],['uv',tex,2],['color',colors,3],['flexibility',flex,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(values,size))
    g.userData.scaffoldCount=indices.length
    g.setIndex(indices.concat(twigs))
    g.computeVertexNormals();g.computeBoundingSphere()
    return g
  }
  return {limb,geometry}
}

function leafBlade(red=false){
  const geo=new T.BufferGeometry()
  const p=[0,0,0],c=[.48,.42,.32],indices=[]
  const ribs=red?[[.21,.38,.065],[.45,.57,.096],[.71,.235,.044]]:[[.26,.37,.1],[.58,.43,.069],[.81,.27,.001]]
  for(const [y,width,fold] of ribs){
    p.push(-width,y,fold-.08, 0,y,fold, width*.95,y+.029,fold-.064)
    c.push(.76,.82,.68, 1.1,1.12,1, .94,1,.78)
  }
  p.push(.061,1,-.109);c.push(1.21,1.16,.91)
  indices.push(0,2,1,0,3,2)
  for(const i of [1,4])indices.push(i,i+1,i+3,i+3,i+1,i+4,i+1,i+2,i+4,i+4,i+2,i+5)
  indices.push(7,8,10,8,9,10)
  const uv=[]
  for(let j=0;j<p.length;j+=3)uv.push(.5+p[j]*(red?.86:1.07),p[j+1])
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}

function foliage(random,red,sources){
  const matrices=[],colors=[],weights=[]
  const palette=(red?[0x535b29,0x77622d,0x953f1e,0xaf501e,0x983018,0x752316,0xd37524]:[0x515b2c,0x636c30,0x807935,0x9a8a3f,0xae9136,0xd59b39,0xb56c24]).map(s=>new T.Color(s))
  function leaf(p,direction,length,bend,tone,exposure,roll){
    const right=V().crossVectors(direction,up)
    if(right.lengthSq()<1e-6)right.set(1,0,0)
    right.normalize().applyAxisAngle(direction,roll)
    const normal=V().crossVectors(right,direction)
    const transform=new T.Matrix4().makeBasis(right,direction,normal)
    transform.scale(V(length*(red?random(.72,.95):random(.46,.71)),length,length)).setPosition(p)
    matrices.push(transform)
    colors.push(palette[tone].clone().multiplyScalar(exposure))
    weights.push(bend,random(0,TAU))
  }
  function crown(parent){
    // Planting-bed instances precede the canopy and carry no flex.
    const count=weights.findIndex((v,i)=>i%2===0 && v>0)/2
    if(count>0){
      const blade=detachedBlade(red)
      const litter=new T.InstancedMesh(blade.geo,blade.mat,count)
      for(let i=0;i<count;i++){
        litter.setMatrixAt(i,matrices[i])
        litter.setColorAt(i,colors[i])
      }
      litter.receiveShadow=true
      parent.add(litter)
      matrices.splice(0,count);colors.splice(0,count);weights.splice(0,2*count)
    }
    const geo=leafBlade(red)
    geo.setAttribute('flexibility',new T.InstancedBufferAttribute(new Float32Array(weights),2))
    const mat=new T.MeshLambertMaterial({map:detachedBlade(red).mat.map,side:T.DoubleSide,vertexColors:true,alphaTest:.4,color:new T.Color(1.22,1.24,1.26)})
    const leaves=new T.InstancedMesh(geo,mat,matrices.length)
    for(let i=0;i<matrices.length;i++){
      leaves.setMatrixAt(i,matrices[i])
      leaves.setColorAt(i,colors[i])
      if(i%17===0 && weights[2*i]>0){
        const point=V().setFromMatrixPosition(matrices[i]).add(parent.position)
        if(red?point.x<2.69:point.x>-2.38)sources.push(point)
      }
    }
    leaves.name=red?'tallow-leaves':'elm-leaves'
    parent.add(animateTree(leaves,true))
    // At street distance each leaf spans only a few pixels. Reuse every
    // instance and its hinge, but only rasterize four faces per blade.
    const distant=geo.clone()
    distant.setIndex([0,3,1,1,3,4,3,6,4,4,6,10])
    return far=>{leaves.geometry=far?distant:geo}
  }
  return {leaf,crown}
}

// The tips fork outwards in small fans. Each child inherits the stiffness
// of its attachment point, keeping the fork together during a gust.
function branchlets(wood,foliage,random,red){
  function shoot(limb,t,dir,len,radius,extraFlex,sections){
    if(red){len*=.64;extraFlex*=1.27;radius*=.81}
    const p=limb.at(t),end=p.clone().addScaledVector(dir,len)
    if(red){
      end.x=Math.min(.121,Math.max(-2.09,end.x))
      end.y=Math.min(4.93,end.y)
    }else{
      end.z=Math.max(-1.82,end.z)
      end.x=Math.min(2.99,end.x)
      if(end.x<-.5)end.y=Math.max(3.74,end.y)
    }
    const mid=p.clone().lerp(end,.52).add(V(random(-.12,.12),random(-.19,.07),random(-.14,.14)).multiplyScalar(len))
    return wood.limb([[...p.toArray(),radius],[...mid.toArray(),radius*.61],[...end.toArray(),radius*.18]],
      sections,sections>5?6:3,limb.bend(t),limb.bend(t)+extraFlex)
  }
  function spray(parent,t,dir,exposure){
    const tip=shoot(parent,t,dir,random(.25,.48),.0046,.041,3)
    const green=Math.floor(red?random(.26,6.13):random(0,5))
    const phase=random(0,TAU)
    for(let i=0;i<9;i++){
      const u=(i+1)/9
      const a=phase+i*2.41+random(-.34,.34)
      const p=tip.at(u)
      const v=V(cos(a),random(-.68,.1),sin(a)).addScaledVector(dir,.66).normalize()
      const tone=Math.max(0,Math.min(6,green+Math.round(random(-1.7,1.61))))
      foliage.leaf(p,v,(red?random(.074,.127):random(.073,.139)),tip.bend(u),tone,exposure*random(.76,1.22),random(-1,1))
    }
  }
  for(const [index,nodes] of (red?tallowLimbs:scaffold).entries()){
    const path=red?nodes.map(([x,y,z,r])=>[x*.84,y*.93,z,r]):nodes
    const leader=wood.limb(path,index===0?32:17,index===0?48:23,0,index===0?.051:.062)
    const first=index===0?(red?.62:.74):.398
    const sprays=red?6:7
    for(let i=0;i<sprays;i++){
      const t=first+(1-first)*(i+1)/sprays
      const a=i*2.3999+index*.83
      const long=index===2||index===3
      const dir=V(cos(a)*.98,random(long?.03:.24,1.21),sin(a)).normalize()
      const secondary=shoot(leader,t,dir,random(.54,1.23),Math.min(leader.radius(t)*.69,.036),.044,7)
      for(let j=0;j<4;j++){
        const b=a+random(-1.6,1.6)
        const d=V(cos(b),random(-.46,.99),sin(b)).normalize()
        const fork=shoot(secondary,.4+.2*j,d,random(.33,.74),.011,.038,5)
        if(random()<(red?.203:.072))continue
        const shade=1-.62*T.MathUtils.smoothstep((red?4.2:6.44)-fork.at(1).y,0,3.81)
        const exposure=shade*random(.74,1.3)
        for(let k=0;k<(red?5:7);k++){
          const angle=b+k*2.4
          const v=V(cos(angle),random(-1.22,.88),sin(angle)).addScaledVector(d,.54).normalize()
          spray(fork,.238+k*(red?.19:.127),v,exposure)
        }
      }
    }
  }
}

function plantingBed(root,m,wood,leaves,random,ground,red){
  const size=red?.61:1
  const h=(x,z)=>{
    const d=Math.hypot(x/.86,z/1.14)/size
    return ground(root.position.x+x,root.position.z+z)+size*.146*Math.exp(-d*d*2.34)-.005
  }
  // Tuck the soil into the shoulder. The outer edge goes below the existing paving.
  const soil=new T.PlaneGeometry(1.85*size,2.35*size,32,36)
  const pos=soil.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i),d=Math.hypot(x/.84,z/1.11)/size
    const y=h(x,z)+random(-.008,.008)-T.MathUtils.smoothstep(d,.76,1.02)*.064
    pos.setXYZ(i,x,y,z)
  }
  soil.computeVertexNormals()
  // The soil is ground, so exclude it from the underside occlusion pass
  // and the water mirror, just like the adjoining shoulder.
  const mound=mesh(root,soil,m.elmSoil)
  mound.castShadow=false
  mound.layers.set(1)
  for(let i=0;i<9;i++){
    const a=i*TAU/9+random(-.18,.18),len=random(.46,.84)
    const nodes=[]
    for(let j=0;j<=5;j++){
      const t=j/5,r=size*(.113+len*t)
      const b=a+.138*sin(t*6.1+a)
      const x=r*cos(b),z=r*sin(b)
      nodes.push([x,h(x,z)+size*.393*pow(1-t,4)-.064*t+.034*sin(4*t),z,size*(.129*pow(1-t,1.5)+.012)])
    }
    wood.limb(nodes,12,13,0,0)
  }
  // Secondary root tips grow through the border into the adjoining soil.
  // Use a separate seed so no additions change the existing branch layout.
  const tips=growWood(randomSequence(red?35:135))
  for(let i=0;i<5;i++){
    const nodes=[]
    for(let j=0;j<=8;j++){
      const r=size*(.12+.164*j)
      const a=(red?Math.PI:0)+.43*(i-2)+.073*sin(j*2+i)
      const x=r*cos(a),z=r*sin(a)
      const y=h(x,z)+.02*sin(j*.9+i)+.018-.005*j
      nodes.push([x,y,z,size*(.055-.0063*j)])
    }
    tips.limb(nodes,8,19,0,0)
  }
  const tendrils=mesh(root,tips.geometry(),m.elmBark)
  tendrils.castShadow=false
  tendrils.layers.set(1)
  const border=new T.Group()
  const stones=Array.from({length:5},(_,i)=>chipped(7*i+3,2,.68))
  for(let k=0;k<18;k++){
    if(red && k%3!==0)continue
    const a=k*TAU/18
    const x=size*(.786*cos(a)+random(-.036,.034)),z=size*(.993*sin(a)+random(-.044,.043))
    const rock=mesh(border,stones[k%5],m.hewn,x,h(x,z)-.025,z)
    rock.scale.set(random(.096,.142),random(.092,.17),random(.13,.191))
    if(red)rock.scale.multiplyScalar(random(.34,.72))
    rock.rotation.set(.12,-a,random(-.29,.28))
  }
  batch(border,root)
  for(let j=0;j<(red?62:109);j++){
    const a=random(0,TAU),r=random(.4,1.46)*size
    const x=r*cos(a),z=r*sin(a)
    if(red?x>.455:x<-.97||Math.abs(r-.91)<.175)continue
    const p=V(x,h(x,z)+.013,z)
    const b=random(0,TAU)
    leaves.leaf(p,V(cos(b),.067,sin(b)).normalize(),random(.055,.121),0,random()<.5?5:6,random(.46,.88),random(-.2,.2))
  }
}

function plant(scene,m,elevation,site,red,sources){
  const root=group(scene,site.x,0,site.z)
  root.name=red?'street-tallow':'gate-elm'
  const random=randomSequence(red?0xace275:undefined),wood=growWood(random),leaves=foliage(random,red,sources)
  plantingBed(root,m,wood,leaves,random,elevation,red)
  branchlets(wood,leaves,random,red)
  const bark=red?m.elmBark.clone():m.elmBark
  if(red)bark.color.multiply(new T.Color(1.12,1.19,1.27))
  const trunk=mesh(root,wood.geometry(),bark)
  trunk.name=red?'tallow-wood':'elm-wood'
  animateTree(trunk)
  const scars=new T.InstancedMesh(chipped(8,2,.86),bark,5)
  // Knots have no flexibility attributes and use a static bark material.
  scars.material=bark.clone()
  scars.material.vertexColors=false
  const mark=new T.Object3D()
  const nodules=red?[[-.193,.94,.018,.047],[-.29,1.28,.097,.052],[-.19,1.01,-.081,.046],[-.475,2.16,.065,.04],[-.098,.35,.092,.053]]:
    [[-.18,1.19,.259,.084],[-.104,1.13,.283,.055],[-.26,1.32,.189,.073],[.095,1.58,.09,.051],[.215,.36,.143,.075]]
  nodules.forEach(([x,y,z,s],i)=>{
    mark.position.set(x,y,z);mark.scale.set(s,s*1.43,s*.74);mark.rotation.set(.29,i,.45)
    mark.updateMatrix();scars.setMatrixAt(i,mark.matrix)
  })
  scars.receiveShadow=true
  scars.layers.set(1)
  root.add(scars)
  const detail=leaves.crown(root)
  let far=false
  return camera=>{
    const d=camera.position.distanceTo(root.position)
    const next=d>(far?13:14)
    if(far===next)return
    far=next
    detail(far)
    const g=trunk.geometry
    g.setDrawRange(0,far?g.userData.scaffoldCount:g.index.count)
  }
}

export function plantTrees(scene,m,elevation){
  const sources=[[],[]]
  const elm=plant(scene,m,elevation,elmSite,false,sources[0])
  const tallow=plant(scene,m,elevation,tallowSite,true,sources[1])
  return {sources,update(camera){elm(camera);tallow(camera)}}
}
