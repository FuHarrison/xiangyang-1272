import * as T from 'three'
import {wind} from './wind.js'
import {randomSequence} from './tree.js'

// A sparse set of additive wave packets, rasterized once in road coordinates.
// RG = surface derivatives, B = crest glint, A = residual pools under tiles.
function impactField(uniforms,outlets){
  const target=new T.WebGLRenderTarget(704,2496,{type:T.HalfFloatType,depthBuffer:false})
  uniforms.impacts={value:target.texture}
  const plane=new T.PlaneGeometry(2,2)
  const max=outlets.length+40
  const packet=new T.InstancedBufferAttribute(new Float32Array(max*4),4)
  packet.setUsage(T.DynamicDrawUsage)
  plane.setAttribute('packet',packet)
  const camera=new T.OrthographicCamera()
  const material=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,transparent:true,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
    vertexShader:`
      attribute vec4 packet;
      varying vec2 offset,info;
      void main(){
        offset=position.xy*.55;
        info=packet.zw;
        vec2 uv=(packet.xy+offset+vec2(4.48,28.8))/vec2(8.96,31.76);
        gl_Position=vec4(uv*2.-1.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 offset,info;
      void main(){
        if(info.x<0.){
          vec2 q=offset;
          q.y+=.051*sin(q.x*18.+info.y);
          q.x+=.043*sin(q.y*19.+info.y);
          float edge=length(q*vec2(1.29+.13*sin(info.y),.97));
          float mask=1.-smoothstep(.083,.43,edge);
          gl_FragColor=vec4(0.,0.,0.,mask*.84);
        }else{
          float r=length(offset),age=info.x;
          float delta=r-(.46*age-.108*age*age);
          float amp=info.y*(1.-smoothstep(.06,.97,age))*smoothstep(.0,.022,r);
          float crest=exp(-pow(abs(delta+.029)*15.,2.))*sin(delta*107.+1.57);
          float slope=amp*crest;
          gl_FragColor=vec4(offset/max(.001,r)*slope,pow(max(0.,crest),2.)*amp,0.);
        }
      }`
  })
  const stamps=new T.InstancedMesh(plane,material,max)
  stamps.frustumCulled=false
  outlets.forEach(({x,z},i)=>packet.setXYZW(i,x-.061,z+.032,-1,i*1.7))
  const active=[]
  const clear=new T.Color()
  function strike(x,z,strength,age=0){
    if(active.length>=max-outlets.length)active.shift()
    active.push({x,z,strength,age})
  }
  function render(renderer,dt){
    let count=outlets.length
    for(let i=active.length-1;i>=0;i--){
      const p=active[i]
      p.age+=dt
      if(p.age>=.97){active.splice(i,1);continue}
      packet.setXYZW(count++,p.x,p.z,p.age,p.strength)
    }
    stamps.count=count
    packet.needsUpdate=true
    const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(target)
    renderer.render(stamps,camera)
    renderer.setRenderTarget(old)
    renderer.setClearColor(clear,alpha)
  }
  return {strike,render}
}

export function runoff(scene,street,uniforms,outlets,stats,onImpact){
  const field=impactField(uniforms,outlets)
  const random=randomSequence(0x45a6c9)
  const streams=outlets.map((p,i)=>({p,age:-random(0,3),index:i,drift:0,burst:0}))
  const water=new T.MeshBasicMaterial({transparent:true,opacity:.79,depthWrite:false})
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,7,5),water,streams.length*7)
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  drops.frustumCulled=false
  drops.layers.set(1)
  drops.renderOrder=3
  scene.add(drops)
  const point=new T.Object3D(),tone=new T.Color()
  function bead(x,y,z,r,stretch,light){
    point.position.set(x,y,z)
    point.scale.set(r,r*stretch,r)
    point.updateMatrix()
    tone.setRGB(1.23*light,1.035*light,.79*light)
    drops.setColorAt(drops.count,tone)
    drops.setMatrixAt(drops.count++,point.matrix)
  }
  function advance(dt){
    drops.count=0
    for(const s of streams){
      const {p,index}=s
      const t=s.age+=dt
      if(t<-.94)continue
      if(t<0){
        const size=.009*T.MathUtils.smoothstep(t,-.94,0)
        bead(p.x,p.y-size,p.z,size,1.18+.49*(1+t),.54)
        s.drift=.072+.089*wind.gust
        continue
      }
      const x=p.x+wind.x*s.drift*t*t,z=p.z+wind.z*s.drift*t*t
      const y=p.y-.009-4.905*t*t,ground=street.elevation(x,z)
      if(y>ground){
        const glint=Math.sin(index+wind.time*8.+t)
        bead(x,y,z,.0061,1.59+t*5.8,.8+.39*glint)
        if(t>.29)bead(x,y+.076*t,z,.003,1.61,.51)
        continue
      }
      // Interpolate time of impact, so even a long frame catches the splash.
      if(!s.burst){
        s.burst=Math.sqrt((p.y-.009-ground)/4.905)
        s.x=p.x+wind.x*s.drift*s.burst**2
        s.z=p.z+wind.z*s.drift*s.burst**2
        field.strike(s.x,s.z,random(.79,1.17),t-s.burst-dt)
        stats.drips++
        onImpact(s.x,ground,s.z)
        if(index===0)stats.dripTime=wind.time
      }
      const age=t-s.burst
      if(age<.25){
        for(let j=0;j<6;j++){
          const a=index*4.3+j*2.4,r=age*(.34+.055*j)
          const dy=age*(.57+.123*j-4.905*age)
          if(dy>0)bead(s.x+Math.cos(a)*r,ground+dy,s.z+Math.sin(a)*r,.0043*(1.-age*3),1.44,.96)
        }
      }else{
        s.burst=0
        s.age=-random(1.04,index===0?2.53:5.9)
      }
    }
    drops.instanceMatrix.needsUpdate=true
    if(drops.instanceColor)drops.instanceColor.needsUpdate=true
  }
  return {strike:field.strike,draw(renderer,dt){advance(dt);field.render(renderer,dt)}}
}
