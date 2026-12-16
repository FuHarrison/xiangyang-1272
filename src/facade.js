import * as T from 'three'
import {mesh,cylinder,beam,patch} from './geometry.js'
import {painted} from './materials.js'
import {rooms} from './rooms.js'
import {wind,windGLSL} from './wind.js'

const {sin,cos,PI}=Math
const tau=2*PI
function medallion(){
  // Raised six-petal centre, with a bead around the perimeter.
  const p=[],uv=[],index=[]
  for(let i=0;i<=6;i++)for(let j=0;j<=24;j++){
    const r=i/6,t=j*tau/24
    const relief=.004*(1+cos(6*t))*sin(PI*r)+.009*(i===0||i===5?1:0)
    p.push(r*.054*cos(t),r*.054*sin(t),relief)
    uv.push(.18+r*.081*cos(t),.39+r*.081*sin(t))
    const k=p.length/3-1
    if(i&&j)index.push(k-26,k-1,k,k-26,k,k-25)
  }
  const g=new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}
function webbing(){
  const map=painted(256,256,c=>{
    c.strokeStyle='#e2d7bf';c.lineWidth=.77
    for(let j=0;j<10;j++){
      const t=j*.157
      c.beginPath();c.moveTo(0,0);c.lineTo(256*cos(t),256*sin(t));c.stroke()
    }
    for(let i=1;i<17;i++){
      const r=i*13
      c.beginPath();c.moveTo(r,0)
      for(let j=0;j<10;j++){
        const a=j*.157,b=a+.078
        c.quadraticCurveTo(.86*r*cos(b),.86*r*sin(b),r*cos(a+.157),r*sin(a+.157))
      }
      if(i%4)c.stroke()
    }
  })
  const m=new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,opacity:.36,depthWrite:false})
  m.userData.fine=true
  return m
}
function ivyMotion(m){
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,wind.uniforms)
    // Instanced stems and the smaller merged offshoots share a wave.
    s.vertexShader=windGLSL+s.vertexShader.replace('#include <project_vertex>',`
      vec4 anchor=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        anchor=instanceMatrix*anchor;
      #endif
      anchor=modelMatrix*anchor;
      float w=sin(3.2*windFrame.w+anchor.y*2.+anchor.x)+.5*sin(5.8*windClock+anchor.y*9.);
      float sway=(.011+.02*windFrame.z)*w;
      anchor.xz+=windFrame.xy*sway;
      anchor.y+=.24*sway;
      vec4 mvPosition=viewMatrix*anchor;
      gl_Position=projectionMatrix*mvPosition;`)
  }
}

export function facadeDetail(m){
  m.room=rooms()
  m.lamp=new T.MeshBasicMaterial({color:0x975529})
  m.lamp.userData.fine=true
  m.web=webbing()
  m.soffit=new T.MeshLambertMaterial({map:m.dark.map,color:0x978775,side:T.DoubleSide})
  m.tenon=new T.MeshStandardMaterial({color:0x64452c,roughness:.89,map:m.weather.map})
  m.tenon.userData.fine=true
  m.rosette=medallion()
  m.glaze=new T.MeshStandardMaterial({map:m.ceramic.map,color:0xcbba9f,roughness:.59})
  m.glaze.userData.fine=true
  m.verdigris=new T.MeshLambertMaterial({map:m.elmSoil.map,color:0x88934b,side:T.DoubleSide})
  m.verdigris.userData.fine=true
  m.tuft=patch(3,2,(u,v)=>[(u-.5)*.17,.031*sin(PI*u)*sin(PI*v),v*.114,u*.31,v*.22])
  ivyMotion(m.moss);ivyMotion(m.lichen)
}

// Tiles already use an individual lip. Worn edges and the real drip attachment
// are offset together. Slivers are restricted to the street-facing pitches.
export function tileEnd(g,m,x,y,z,i,seed,scale=1){
  const a=sin(391.7*i+seed)*.5+.5
  if(a>.065){
    const disk=mesh(g,m.rosette,m.glaze,x,y,z)
    disk.scale.setScalar(scale)
    disk.rotation.z=sin(i*7.7)*.18
  }
  if(a<.12){
    const tuft=mesh(g,m.tuft,m.verdigris,x+.073,y+.005,z-.092)
    tuft.rotation.x=.57
    tuft.scale.set(.26+a*4,.69,.95)
  }
  if(a>.943){
    const chip=mesh(g,m.tuft,m.straw,x-.07,y+.022,z-.132)
    chip.scale.set(.21,.52,.66)
    chip.rotation.set(.26,a*7.12,.33)
  }
}
export function pin(g,m,x,y,z,r=.019){
  const pin=cylinder(g,m.tenon,x,y,z,r,r*.64,r*.89,9)
  pin.rotation.x=PI/2
}
export function cobweb(g,m,x,y,z,size){
  const sheet=mesh(g,new T.PlaneGeometry(size,size),m.web,x+size/2,y-size/2,z)
  sheet.rotation.y=.23
}
export function fissure(g,m,x,y,z,length,seed){
  const points=[]
  for(let i=0;i<7;i++)points.push([x+.006*sin(i*4.7+seed),y+length*i/6,z-.002*i])
  for(let i=0;i<6;i++)beam(g,m.shadow,points[i],points[i+1],.005-i*.00067,.004-i*.00059,4)
}
