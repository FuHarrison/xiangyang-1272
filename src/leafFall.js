import * as T from 'three'
import {wind} from './wind.js'
import {detachedBlade} from './leafDetail.js'
import {randomSequence} from './tree.js'

const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep

// Each species keeps its own small instance pool. In-flight leaves start
// on real twigs. Keep the roots, settled litter and tips in the same space.
export function leafFall(scene,street,sources,strike,stats){
  const random=randomSequence(0x199eb)
  const transform=new T.Object3D(),col=new T.Color()
  const surface=street.elevation
  const families=sources.map((anchors,index)=>{
    const red=index===1
    const palette=red?[0xac3015,0xb34a17,0x85341d,0xd36716]:[0xcda232,0xc9811d,0xc6ac42,0x996322]
    const {mat,geo}=detachedBlade(red)
    const batch=new T.InstancedMesh(geo,mat,156)
    batch.name=red?'drifting-tallow':'drifting-elm'
    batch.frustumCulled=false
    batch.castShadow=batch.receiveShadow=true
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(batch)
    const leaves=[]
    function spawn(x,z,y){
      const onGround=y===undefined
      leaves.push({
        x,z,y:y??surface(x,z),phase:random(0,2*PI),azimuth:random(0,2*PI),
        speed:random(.73,1.19),rate:random(1.89,3.23),drag:random(.28,.59),
        length:random(.074,.128),tone:palette[Math.floor(random(0,4))],
        onGround,rest:onGround?8:0,litter:onGround,wet:onGround&&street.pooled(x,z)
      })
    }
    // Windrows against the margins, with a few loose leaves crossing the paving.
    for(let j=0;j<18;j++){
      const side=random()<.52?-1:1
      const near=j<5
      const x=side*random(2.12,2.84),z=near?random(-11,-1):random(-26.3,-15.74)
      const group=Math.floor(random(2,7))
      for(let i=0;i<group;i++){
        const a=x+random(-.4,.32),b=z+random(-.75,.75)
        if(Math.abs(a)<2.9)spawn(a,b)
      }
    }
    for(let i=0;i<14;i++)spawn(random(-2.23,2.27),random(-25.64,-4.21))
    let next=0
    // Follow the underlying triangle slope instead of levitating above a
    // global water plane. The leaf is hinged at its stem.
    function plane(l){
      const dx=.062*sin(l.azimuth),dz=.062*cos(l.azimuth)
      l.pitch=Math.atan2(surface(l.x+dx,l.z+dz)-l.y,.062)
      l.roll=Math.atan2(surface(l.x+dz,l.z-dx)-l.y,.062)
    }
    function step(dt,clock,gust){
      next-=dt*(.46+1.21*gust)
      if(next<=0 && leaves.length<batch.instanceMatrix.count){
        const a=anchors[Math.floor(random(0,anchors.length))]
        spawn(a.x,a.z,a.y)
        next=random(.61,1.86)
      }
      batch.count=0
      for(let k=leaves.length-1;k>=0;k--){
        const l=leaves[k]
        if(!l.litter&&l.rest>18){leaves.splice(k,1);continue}
        const w=clock*l.rate+l.phase
        let size=l.length,spin=l.azimuth,tip=0,bank=0,y
        if(!l.onGround){
          const lee=smooth(l.x,-2.85,-1.6)
          const speed=(.47+.82*gust)*(red?l.drag:l.drag*.58)*lee
          l.x+=dt*(wind.x*speed+.28*sin(w)+.11*sin(2.13*w)+.095*(1-lee))
          l.z+=dt*(wind.z*speed+.32*cos(.91*w))
          l.y-=dt*l.speed*(.95+.35*sin(2*w)+.14*cos(w))
          l.azimuth+=dt*(.75+gust+.5*sin(w))
          const floor=surface(l.x,l.z)
          if(l.y<=floor+.009){
            l.onGround=true
            l.y=floor
            l.wet=street.pooled(l.x,l.z)
            stats.landed++
            if(l.wet){
              strike(l.x,l.z,.53)
              stats.leafRipples++
              stats.lastLeaf=[l.x,l.z,wind.time]
            }
          }
        }
        if(l.onGround){
          l.rest+=dt
          if(!l.litter)size*=1.-smooth(l.rest,15,18)
          const hop=l.wet?0:Math.max(0,1.-l.rest/.56)
          if(hop>0){
            l.x+=wind.x*dt*hop*.43
            l.z+=wind.z*dt*hop*.43
            l.y=surface(l.x,l.z)
            l.azimuth+=dt*hop*2.3
          }
          if(l.pitch===undefined||hop>0)plane(l)
          const rustle=!l.wet&&l.phase>4.3?smooth(gust,.51,.93)*(.18+.17*sin(4*w)):0
          tip=l.pitch+.08+rustle+.35*hop
          bank=l.roll+hop*sin(w)
          y=l.y+.006+.045*hop*Math.abs(sin(l.rest*13.3))
          spin=l.azimuth
        }else{
          tip=.49*sin(w*1.91)+.28
          bank=1.04*sin(w)+.82*cos(w*1.57)
          y=l.y
        }
        transform.position.set(l.x,y,l.z)
        transform.rotation.set(PI/2-tip,spin,bank,'YXZ')
        transform.scale.set(size*(red?.84:.63),size,size)
        transform.updateMatrix()
        const value=l.onGround?(l.wet?.67:.77):1.31
        col.setHex(l.tone).multiplyScalar(value)
        batch.setColorAt(batch.count,col)
        batch.setMatrixAt(batch.count++,transform.matrix)
      }
    }
    return {step,flush(){
      batch.instanceMatrix.needsUpdate=true
      batch.instanceColor.needsUpdate=true
      stats.flying+=leaves.reduce((n,l)=>n+Number(!l.onGround),0)
    }}
  })
  // Pre-roll only the leaf simulation. The opening already has leaves in flight.
  for(let i=-145;i<0;i++)for(const f of families)f.step(.04,.04*i,.47)
  return dt=>{
    stats.flying=0
    for(const f of families){f.step(dt,wind.time,wind.gust);f.flush()}
  }
}
