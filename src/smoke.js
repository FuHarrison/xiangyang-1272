import {wind,windGLSL} from './wind.js'
import * as T from 'three'
import {group,mesh,batch,beam,cylinder,lathe,ring} from './geometry.js'
import {brazier} from './fire.js'
import {noise} from './shaders.js'

function lanterns(scene,m){
  const fixtures=[]
  const template=new T.Group()
  const silk=new T.MeshStandardMaterial({color:0xe1862d,emissive:0xff7517,emissiveIntensity:2.21})
  const positions=[[3.405,2.38,-6.36],[3.57,2.39,-10.25],[3.55,2.29,-16.81],[-3.5,2.23,-12.71]]
  {
    const parts=new T.Group()
    const g=group(parts,0,-1.02,0)
    beam(g,m.dark,[0,.162,0],[0,1.02,0],.014)
    lathe(g,silk,0,0,0,[[0,-.196],[.102,-.196],[.153,-.159],[.164,-.117],[.164,.13],[.15,.168],[.103,.198],[0,.2]])
    for(let j=-7;j<=7;j++){
      ring(g,m.rope,0,j*.023,0,.164-Math.max(0,Math.abs(j)-5)**2*.003,.0029)
    }
    for(let j=0;j<8;j++){
      const a=j*.7854
      beam(g,m.rope,[.164*Math.sin(a),-.148,.164*Math.cos(a)],[.164*Math.sin(a),.148,.164*Math.cos(a)],.004)
    }
    for(const s of [-1,1])cylinder(g,m.dark,0,.212*s,0,.108,.04,.104,24)
    batch(parts,template)
  }
  for(const [x,y,z] of positions){
    const pivot=group(scene,x,y+1.02,z)
    pivot.add(template.clone())
    if(z>-9){
      const lamp=new T.PointLight(0xff9629,5.82,4.8,2)
      lamp.position.set(.21,-1.04,0)
      pivot.add(lamp)
    }
    fixtures.push(pivot)
  }
  return t=>{
    for(const [i,hinge] of fixtures.entries()){
      const swing=.011+.078*wind.gust+.013*Math.sin(2.8*t+i*.6-.48)
        +.006*Math.sin(3.62*t+.71*i)
      hinge.rotation.set(-wind.z*swing,.019*Math.sin(1.44*t+i),wind.x*swing)
    }
  }
}
// Several offset plumes carry finer whorls upwards into a broad crosswind.
function haze(scene,time){
  for(const [x,y,z,w,h,opacity,seed] of [
    [-11.94,10.26,-41,10,12.5,.76,3],[-12.85,10.45,-43,9.2,14.7,.78,7],
    [-13.88,10.6,-44.5,15,15.6,.46,17],[2.49,.95,-3.86,1.46,1.47,.127,5]
  ]){
    const near=z>-10
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{...wind.uniforms,time,seed:{value:seed},opacity:{value:opacity},nearFire:{value:near}},
      vertexShader:`varying vec2 v;
        void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:windGLSL+noise+`
        varying vec2 v;
        uniform mat4 modelMatrix;
        uniform float time,seed,opacity;
        uniform bool nearFire;
        void main(){
          float y=v.y;
          float t=(.64*time+.36*windFrame.w)*(nearFire?.31:.039);
          vec2 right=normalize(vec2(modelMatrix[0].x,modelMatrix[0].z));
          float drift=dot(windFrame.xy,right)*(.62+.69*windFrame.z);
          float x=v.x-.5-(nearFire?.27:.386)*drift*y*(.42+.58*y);
          x+=.033*sin(y*13.+seed-3.*t)+.021*cos(23.*y-4.*t+seed*7.);
          vec2 p=vec2(x*6.7,(y-t)*5.1)+seed;
          vec2 wind=vec2(fractal(p*1.21),fractal(p*.96+31.))-.5;
          vec2 curl=p*2.27+wind*5.11+vec2(.83*t,0.);
          float eddy=fractal(curl);
          float grain=nearFire?n2(p*6.+wind*3.+t):fractal(curl*3.1+eddy*2.4);
          float width=.044+.186*y;
          float axis=x+(.13+.42*y)*wind.x+.113*(eddy-.5);
          float band=1.-smoothstep(.04,1.48,abs(axis)/width);
          float density=band*(.7+.63*wind.y)+.57*(eddy-.5)+.44*(grain-.5);
          float wisps=smoothstep(.076,.83,density);
          float a=opacity*wisps*smoothstep(.01,.13,y)*(1.-smoothstep(.18,1.,y));
          a*=smoothstep(0.,.13,v.x)*(1.-smoothstep(.88,1.,v.x));
          // Backlit edges stay warm, denser folds shade each other.
          float light=smoothstep(-.22,.88,.3+.42*axis/width+.51*y-.64*wisps+.67*(grain-.5));
          vec3 tint=mix(vec3(.045,.034,.046),vec3(.81,.41,.177),light);
          if(nearFire)tint=mix(vec3(.6,.272,.086),vec3(.26,.29,.38),smoothstep(.0,.45,y));
          gl_FragColor=vec4(tint,a);
        }`
    })
    mat.forceSinglePass=true
    const o=mesh(scene,new T.PlaneGeometry(w,h),mat,x,y+h*.5,z)
    o.onBeforeRender=(renderer,scene,camera)=>{
      o.rotation.y=Math.atan2(camera.position.x-x,camera.position.z-z)
      o.updateMatrixWorld()
    }
    o.renderOrder=near?3:1
  }
}
export function fireAndSmoke(scene,root,m,contact){
  const time={value:0}
  const sway=lanterns(scene,m)
  haze(scene,time)
  const burn=brazier(scene,root,m,contact,time)
  return {prepare:burn.prepare,fire:burn.fire,update(t){time.value=t;sway(t);burn.update(t)}}
}
